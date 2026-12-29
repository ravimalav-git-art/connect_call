import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native';

const WEATHER_CITY_KEY = 'connectcall_weather_city_v1';
const WEATHER_CACHE_KEY = 'connectcall_weather_cache_v1';
const LOCATION_ASKED_KEY = 'connectcall_location_asked_v1';

export interface WeatherCity {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  isCurrentLocation?: boolean;
}

export interface WeatherForecast {
  city: WeatherCity;
  timezone: string;
  fetchedAt: number;
  current: {
    temperature: number;
    apparentTemperature: number;
    humidity: number;
    cloudCover: number;
    windSpeed: number;
    pressure: number;
    precipitation: number;
    weatherCode: number;
    isDay: boolean;
  };
  hourly: Array<{
    time: string;
    temperature: number;
    weatherCode: number;
  }>;
  daily: Array<{
    date: string;
    weatherCode: number;
    tempMax: number;
    tempMin: number;
    sunrise: string;
    sunset: string;
    uvIndexMax: number;
  }>;
}

export const DEFAULT_CITY: WeatherCity = {
  name: 'New Delhi',
  country: 'India',
  admin1: 'Delhi',
  latitude: 28.6139,
  longitude: 77.209,
};

export const PRESET_CITIES: WeatherCity[] = [
  DEFAULT_CITY,
  { name: 'Mumbai', country: 'India', admin1: 'Maharashtra', latitude: 19.076, longitude: 72.8777 },
  { name: 'Jaipur', country: 'India', admin1: 'Rajasthan', latitude: 26.9124, longitude: 75.7873 },
  { name: 'Bengaluru', country: 'India', admin1: 'Karnataka', latitude: 12.9716, longitude: 77.5946 },
  { name: 'Dubai', country: 'UAE', latitude: 25.2048, longitude: 55.2708 },
  { name: 'London', country: 'UK', latitude: 51.5072, longitude: -0.1276 },
];

export function describeWeatherCode(code: number, isDay = true): {
  label: string;
  kind: 'sun' | 'partly' | 'cloud' | 'rain' | 'storm' | 'fog';
} {
  if (code === 0) return { label: isDay ? 'Clear Sky' : 'Clear Night', kind: 'sun' };
  if (code === 1 || code === 2) return { label: 'Partly Cloudy', kind: 'partly' };
  if (code === 3) return { label: 'Overcast Clouds', kind: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Misty Fog', kind: 'fog' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: 'Rain Showers', kind: 'rain' };
  }
  if (code >= 71 && code <= 77) return { label: 'Snow / Frost', kind: 'cloud' };
  if (code >= 95) return { label: 'Thunderstorm', kind: 'storm' };
  return { label: 'Cloudy', kind: 'cloud' };
}

export async function loadSavedCity(): Promise<WeatherCity> {
  try {
    const raw = await AsyncStorage.getItem(WEATHER_CITY_KEY);
    if (raw) {
      return JSON.parse(raw) as WeatherCity;
    }
  } catch {
    // Fallback
  }
  return DEFAULT_CITY;
}

export async function saveWeatherCity(city: WeatherCity): Promise<void> {
  await AsyncStorage.setItem(WEATHER_CITY_KEY, JSON.stringify(city)).catch(() => {});
}

export async function loadCachedWeather(): Promise<WeatherForecast | null> {
  try {
    const raw = await AsyncStorage.getItem(WEATHER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as WeatherForecast) : null;
  } catch {
    return null;
  }
}

export async function searchWeatherCities(query: string): Promise<WeatherCity[]> {
  const clean = query.trim();
  if (!clean) {
    return [];
  }
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('City lookup failed');
  }
  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
    }>;
  };
  return (data.results || []).map(r => ({
    name: r.name,
    country: r.country || '',
    admin1: r.admin1,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

export async function fetchLiveWeather(city: WeatherCity): Promise<WeatherForecast> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.latitude}&longitude=${city.longitude}` +
    '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,surface_pressure' +
    '&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max' +
    '&forecast_days=7&timezone=auto';

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Unable to fetch live weather');
  }
  const json = (await res.json()) as any;
  const cur = json.current || {};
  const hourly = json.hourly || {};
  const daily = json.daily || {};

  const nowIsoPrefix = new Date().toISOString().slice(0, 13);
  const hourlyTimes: string[] = hourly.time || [];
  let startIdx = hourlyTimes.findIndex(t => t >= nowIsoPrefix);
  if (startIdx < 0) {
    startIdx = 0;
  }

  const forecast: WeatherForecast = {
    city,
    timezone: String(json.timezone || 'UTC'),
    fetchedAt: Date.now(),
    current: {
      temperature: Number(cur.temperature_2m ?? 0),
      apparentTemperature: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
      humidity: Number(cur.relative_humidity_2m ?? 0),
      cloudCover: Number(cur.cloud_cover ?? 0),
      windSpeed: Number(cur.wind_speed_10m ?? 0),
      pressure: Math.round(Number(cur.surface_pressure ?? 1013)),
      precipitation: Number(cur.precipitation ?? 0),
      weatherCode: Number(cur.weather_code ?? 0),
      isDay: Boolean(cur.is_day ?? 1),
    },
    hourly: hourlyTimes.slice(startIdx, startIdx + 12).map((t, i) => ({
      time: t,
      temperature: Number(hourly.temperature_2m?.[startIdx + i] ?? 0),
      weatherCode: Number(hourly.weather_code?.[startIdx + i] ?? 0),
    })),
    daily: (daily.time || []).map((date: string, i: number) => ({
      date,
      weatherCode: Number(daily.weather_code?.[i] ?? 0),
      tempMax: Number(daily.temperature_2m_max?.[i] ?? 0),
      tempMin: Number(daily.temperature_2m_min?.[i] ?? 0),
      sunrise: String(daily.sunrise?.[i] ?? ''),
      sunset: String(daily.sunset?.[i] ?? ''),
      uvIndexMax: Number(daily.uv_index_max?.[i] ?? 0),
    })),
  };

  await AsyncStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(forecast)).catch(() => {});
  return forecast;
}

export async function isDeviceLocationEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  const mod = NativeModules.LocationModule;
  if (!mod?.isLocationEnabled) {
    return false;
  }
  try {
    return Boolean(await mod.isLocationEnabled());
  } catch {
    return false;
  }
}

export async function hasLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const [fine, coarse] = await Promise.all([
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION),
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION),
  ]);
  return fine || coarse;
}

export async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const already = await hasLocationPermission();
  if (already) {
    return true;
  }
  const results = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
  ]);
  return (
    results[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED ||
    results[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED
  );
}

let firstRunAsk: Promise<void> | null = null;

/** Asks for location the first time the app opens, so Home can show the local weather. */
export function askLocationOnFirstRun(): Promise<void> {
  firstRunAsk ??= (async () => {
    if (await AsyncStorage.getItem(LOCATION_ASKED_KEY)) {
      return;
    }
    const granted = await requestLocationPermission();
    await AsyncStorage.setItem(LOCATION_ASKED_KEY, '1');
    if (granted && Platform.OS === 'android') {
      const enabled = await isDeviceLocationEnabled();
      if (!enabled) {
        Alert.alert('Turn On Location', 'Turn on phone location to see the weather where you are.', [
          { text: 'Not Now', style: 'cancel' },
          {
            text: 'Turn On',
            onPress: () => {
              Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() =>
                Linking.openSettings(),
              );
            },
          },
        ]);
      } else if (NativeModules.LocationModule?.getCurrentLocation) {
        detectCurrentLocationCity(false)
          .then(city => fetchLiveWeather(city))
          .catch(() => {});
      }
    }
  })().catch(() => {});
  return firstRunAsk;
}

export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number,
): Promise<WeatherCity> {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`;
    const res = await fetch(url);
    if (res.ok) {
      const data = (await res.json()) as {
        city?: string;
        locality?: string;
        principalSubdivision?: string;
        countryName?: string;
      };
      const name =
        data.city ||
        data.locality ||
        data.principalSubdivision ||
        'Current Location';
      return {
        name,
        admin1: data.principalSubdivision || '',
        country: data.countryName || '',
        latitude,
        longitude,
        isCurrentLocation: true,
      };
    }
  } catch {
    // Fallback to raw coordinates label
  }
  return {
    name: `My Location (${latitude.toFixed(2)}, ${longitude.toFixed(2)})`,
    country: 'Live GPS',
    latitude,
    longitude,
    isCurrentLocation: true,
  };
}

export async function detectCurrentLocationCity(
  promptPermission = true,
): Promise<WeatherCity> {
  if (Platform.OS !== 'android') {
    throw new Error('GPS location requires Android device');
  }
  const granted = promptPermission
    ? await requestLocationPermission()
    : await hasLocationPermission();
  if (!granted) {
    throw new Error('LOCATION_PERMISSION_DENIED');
  }
  const mod = NativeModules.LocationModule;
  if (!mod?.getCurrentLocation) {
    throw new Error('Location module unavailable');
  }
  const coords = (await mod.getCurrentLocation()) as {
    latitude: number;
    longitude: number;
  };
  const resolved = await reverseGeocodeCoords(coords.latitude, coords.longitude);
  await saveWeatherCity(resolved);
  return resolved;
}
