import {
  Cloud,
  CloudLightning,
  CloudRain,
  Droplets,
  Gauge,
  Globe,
  LocateFixed,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  DEFAULT_CITY,
  PRESET_CITIES,
  type WeatherCity,
  type WeatherForecast,
  describeWeatherCode,
  detectCurrentLocationCity,
  fetchLiveWeather,
  isDeviceLocationEnabled,
  loadCachedWeather,
  loadSavedCity,
  saveWeatherCity,
  searchWeatherCities,
} from '../services/weatherService';
import { colors, fontFamilies, radius, spacing, typography } from '../theme/theme';

const WORLD_ZONES = [
  { label: 'India (IST)', offsetMinutes: 330 },
  { label: 'Dubai (GST)', offsetMinutes: 240 },
  { label: 'London (UTC)', offsetMinutes: 0 },
  { label: 'New York (EST)', offsetMinutes: -300 },
  { label: 'Tokyo (JST)', offsetMinutes: 540 },
];

function formatWorldClock(now: Date, offsetMinutes: number): string {
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const target = new Date(utcMs + offsetMinutes * 60_000);
  return target.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const WeatherScreen: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const [city, setCity] = useState<WeatherCity>(DEFAULT_CITY);
  const [forecast, setForecast] = useState<WeatherForecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [useFahrenheit, setUseFahrenheit] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [cityResults, setCityResults] = useState<WeatherCity[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  const cloudFloat = useSharedValue(0);

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    cloudFloat.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(5, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [cloudFloat]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: cloudFloat.value }],
  }));

  const loadCityWeather = useCallback(async (targetCity: WeatherCity) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLiveWeather(targetCity);
      setForecast(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh weather');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleUseCurrentLocation = useCallback(
    async (silent = false) => {
      setLocating(true);
      try {
        const gpsCity = await detectCurrentLocationCity(!silent);
        setCity(gpsCity);
        setCityResults([]);
        await loadCityWeather(gpsCity);
        return true;
      } catch (err: any) {
        if (!silent) {
          const code = String(err?.code || err?.message || '');
          if (code.includes('LOCATION_DISABLED')) {
            Alert.alert(
              'Turn On Location',
              'Phone Location (GPS) band hai. Current location ka weather dekhne ke liye Location ON karein.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Open Location Settings',
                  onPress: () => {
                    Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(
                      () => Linking.openSettings(),
                    );
                  },
                },
              ],
            );
          } else {
            Alert.alert(
              'Location Unavailable',
              err instanceof Error ? err.message : 'Unable to read current GPS location.',
            );
          }
        }
        return false;
      } finally {
        setLocating(false);
      }
    },
    [loadCityWeather],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [savedCity, cached, gpsOn] = await Promise.all([
        loadSavedCity(),
        loadCachedWeather(),
        isDeviceLocationEnabled(),
      ]);
      if (!mounted) {
        return;
      }
      setCity(savedCity);
      if (cached) {
        setForecast(cached);
      }
      const located = gpsOn && (await handleUseCurrentLocation(true));
      if (!located && mounted) {
        loadCityWeather(savedCity);
      }
    })();

    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        isDeviceLocationEnabled()
          .then(on => {
            if (on) {
              handleUseCurrentLocation(true);
            }
          })
          .catch(() => {});
      }
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, [loadCityWeather, handleUseCurrentLocation]);

  const handleSelectCity = async (next: WeatherCity) => {
    setCity(next);
    setCityResults([]);
    setSearchText('');
    await saveWeatherCity(next);
    loadCityWeather(next);
  };

  const handleSearchCity = async () => {
    if (!searchText.trim()) {
      return;
    }
    setSearching(true);
    try {
      const list = await searchWeatherCities(searchText);
      setCityResults(list);
    } catch {
      setCityResults([]);
    } finally {
      setSearching(false);
    }
  };

  const formatTemp = (celsius: number) => {
    if (useFahrenheit) {
      return `${Math.round((celsius * 9) / 5 + 32)}°F`;
    }
    return `${Math.round(celsius)}°C`;
  };

  const renderWeatherIcon = (kind: string, size = 48) => {
    if (kind === 'sun') return <Sun size={size} color={colors.accentAmber} />;
    if (kind === 'rain') return <CloudRain size={size} color={colors.accentCyan} />;
    if (kind === 'storm') return <CloudLightning size={size} color={colors.accentPurple} />;
    return <Cloud size={size} color={colors.accentCyan} />;
  };

  const currentDesc = forecast
    ? describeWeatherCode(forecast.current.weatherCode, forecast.current.isDay)
    : { label: 'Loading Clouds...', kind: 'cloud' };

  const liveTimeStr = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const liveDateStr = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Live Time Header Card */}
      <Animated.View entering={FadeInDown.duration(350)} style={styles.clockCard}>
        <View style={styles.clockTop}>
          <View>
            <Text style={styles.clockLabel}>LIVE SYSTEM CLOCK</Text>
            <Text style={styles.clockTime}>{liveTimeStr}</Text>
            <Text style={styles.clockDate}>{liveDateStr}</Text>
          </View>
          <TouchableOpacity
            onPress={() => setUseFahrenheit(prev => !prev)}
            style={styles.unitPill}>
            <Text style={styles.unitText}>{useFahrenheit ? '°F' : '°C'}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.worldRow}>
          {WORLD_ZONES.map(z => (
            <View key={z.label} style={styles.worldChip}>
              <Globe size={12} color={colors.accentCyan} />
              <Text style={styles.worldCity}>{z.label}</Text>
              <Text style={styles.worldTime}>{formatWorldClock(now, z.offsetMinutes)}</Text>
            </View>
          ))}
        </ScrollView>
      </Animated.View>

      {/* City Search Bar */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Search size={17} color={colors.textMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search city for live cloud weather..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
            onSubmitEditing={handleSearchCity}
          />
        </View>
        <TouchableOpacity onPress={handleSearchCity} style={styles.searchBtn}>
          {searching ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <Search size={18} color={colors.white} />
          )}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => handleUseCurrentLocation(false)}
          style={styles.gpsBtn}
          accessibilityLabel="Use current location">
          {locating ? (
            <ActivityIndicator size="small" color={colors.primaryGlow} />
          ) : (
            <LocateFixed size={18} color={colors.primaryGlow} />
          )}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => loadCityWeather(city)} style={styles.refreshBtn}>
          <RefreshCw size={18} color={colors.accentCyan} />
        </TouchableOpacity>
      </View>

      {cityResults.length > 0 && (
        <View style={styles.dropdownCard}>
          {cityResults.map((c, idx) => (
            <TouchableOpacity
              key={`${c.name}-${c.latitude}-${idx}`}
              onPress={() => handleSelectCity(c)}
              style={styles.dropdownRow}>
              <Text style={styles.dropdownTitle}>
                {c.name}
                {c.admin1 ? `, ${c.admin1}` : ''}
              </Text>
              <Text style={styles.dropdownSub}>{c.country}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Preset Cities + Live GPS Chip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetScroll}>
        <TouchableOpacity
          onPress={() => handleUseCurrentLocation(false)}
          style={[styles.gpsChip, city.isCurrentLocation && styles.gpsChipActive]}>
          <LocateFixed size={13} color={colors.primaryGlow} />
          <Text style={styles.gpsChipText}>My Location</Text>
        </TouchableOpacity>
        {PRESET_CITIES.map(pc => {
          const active = !city.isCurrentLocation && pc.name === city.name;
          return (
            <TouchableOpacity
              key={pc.name}
              onPress={() => handleSelectCity(pc)}
              style={[styles.cityChip, active && styles.cityChipActive]}>
              <Text style={[styles.cityChipText, active && styles.cityChipTextActive]}>
                {pc.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Main Cloud Weather Hero */}
      <View style={styles.heroCard}>
        <View style={styles.heroLeft}>
          <View style={styles.cityTitleRow}>
            <Text style={styles.cityHeading}>{city.name}</Text>
            {city.isCurrentLocation && (
              <View style={styles.liveLocPill}>
                <LocateFixed size={11} color={colors.primaryGlow} />
                <Text style={styles.liveLocText}>GPS LIVE</Text>
              </View>
            )}
          </View>
          <Text style={styles.citySub}>
            {city.admin1 ? `${city.admin1}, ` : ''}
            {city.country}
          </Text>
          <Text style={styles.tempBig}>
            {forecast ? formatTemp(forecast.current.temperature) : '--'}
          </Text>
          <Text style={styles.weatherLabel}>{currentDesc.label}</Text>
          {forecast && (
            <Text style={styles.feelsLike}>
              Feels like {formatTemp(forecast.current.apparentTemperature)} • Cloud Cover{' '}
              {forecast.current.cloudCover}%
            </Text>
          )}
        </View>

        <Animated.View style={[styles.heroIconWrap, floatStyle]}>
          {loading && !forecast ? (
            <ActivityIndicator size="large" color={colors.accentCyan} />
          ) : (
            renderWeatherIcon(currentDesc.kind, 68)
          )}
        </Animated.View>
      </View>

      {error && <Text style={styles.errorText}>{error}</Text>}

      {/* Cloud & Atmosphere Telemetry */}
      {forecast && (
        <>
          <View style={styles.telemetryGrid}>
            <View style={styles.teleCard}>
              <Cloud size={18} color={colors.accentCyan} />
              <Text style={styles.teleVal}>{forecast.current.cloudCover}%</Text>
              <Text style={styles.teleLbl}>Cloud Cover</Text>
            </View>
            <View style={styles.teleCard}>
              <Droplets size={18} color={colors.primaryGlow} />
              <Text style={styles.teleVal}>{forecast.current.humidity}%</Text>
              <Text style={styles.teleLbl}>Humidity</Text>
            </View>
            <View style={styles.teleCard}>
              <Wind size={18} color={colors.accentAmber} />
              <Text style={styles.teleVal}>{forecast.current.windSpeed} km/h</Text>
              <Text style={styles.teleLbl}>Wind Speed</Text>
            </View>
            <View style={styles.teleCard}>
              <Gauge size={18} color={colors.accentPurple} />
              <Text style={styles.teleVal}>{forecast.current.pressure} hPa</Text>
              <Text style={styles.teleLbl}>Pressure</Text>
            </View>
          </View>

          {forecast.daily[0] && (
            <View style={styles.sunCard}>
              <View style={styles.sunCol}>
                <Sunrise size={20} color={colors.accentAmber} />
                <Text style={styles.sunVal}>
                  {forecast.daily[0].sunrise.slice(-5) || '--:--'}
                </Text>
                <Text style={styles.sunLbl}>Sunrise</Text>
              </View>
              <View style={styles.sunCol}>
                <Thermometer size={20} color={colors.primaryGlow} />
                <Text style={styles.sunVal}>UV {forecast.daily[0].uvIndexMax}</Text>
                <Text style={styles.sunLbl}>Max UV</Text>
              </View>
              <View style={styles.sunCol}>
                <Sunset size={20} color={colors.danger} />
                <Text style={styles.sunVal}>
                  {forecast.daily[0].sunset.slice(-5) || '--:--'}
                </Text>
                <Text style={styles.sunLbl}>Sunset</Text>
              </View>
            </View>
          )}

          {/* Hourly Forecast */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Next 12 Hours</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {forecast.hourly.map(h => {
                const desc = describeWeatherCode(h.weatherCode, true);
                return (
                  <View key={h.time} style={styles.hourItem}>
                    <Text style={styles.hourTime}>{h.time.slice(-5)}</Text>
                    {renderWeatherIcon(desc.kind, 22)}
                    <Text style={styles.hourTemp}>{formatTemp(h.temperature)}</Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>

          {/* 7-Day Forecast */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>7-Day Cloud Forecast</Text>
            {forecast.daily.map((d, idx) => {
              const desc = describeWeatherCode(d.weatherCode, true);
              const dayName =
                idx === 0
                  ? 'Today'
                  : new Date(`${d.date}T12:00:00`).toLocaleDateString([], {
                      weekday: 'short',
                    });
              return (
                <View key={d.date} style={styles.dayRow}>
                  <Text style={styles.dayName}>{dayName}</Text>
                  <View style={styles.dayMid}>
                    {renderWeatherIcon(desc.kind, 18)}
                    <Text style={styles.dayCond}>{desc.label}</Text>
                  </View>
                  <Text style={styles.dayTemps}>
                    {formatTemp(d.tempMax)} / {formatTemp(d.tempMin)}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  clockCard: {
    margin: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderBright,
  },
  clockTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  clockLabel: {
    ...typography.small,
    color: colors.primaryGlow,
    letterSpacing: 1.1,
  },
  clockTime: {
    fontFamily: fontFamilies.mono,
    fontSize: 32,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 4,
  },
  clockDate: {
    ...typography.description,
    color: colors.textSecondary,
    marginTop: 2,
  },
  unitPill: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  unitText: {
    ...typography.h3,
    color: colors.accentCyan,
  },
  worldRow: {
    marginTop: spacing.md,
  },
  worldChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    marginRight: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  worldCity: {
    ...typography.small,
    color: colors.textSecondary,
  },
  worldTime: {
    ...typography.small,
    color: colors.textPrimary,
  },
  searchRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: 8,
    marginBottom: spacing.sm,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
  },
  searchBtn: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsBtn: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 163, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 163, 0.35)',
  },
  gpsChipActive: {
    borderColor: colors.primaryGlow,
  },
  gpsChipText: {
    ...typography.small,
    color: colors.primaryGlow,
    fontWeight: '700',
  },
  cityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  liveLocPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  liveLocText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.primaryGlow,
  },
  dropdownCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  dropdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dropdownTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  dropdownSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  presetScroll: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    gap: 8,
  },
  cityChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cityChipActive: {
    backgroundColor: colors.accentCyanMuted,
    borderColor: colors.accentCyan,
  },
  cityChipText: {
    ...typography.small,
    color: colors.textSecondary,
  },
  cityChipTextActive: {
    color: colors.accentCyan,
  },
  heroCard: {
    margin: spacing.lg,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLeft: {
    flex: 1,
    paddingRight: spacing.md,
  },
  cityHeading: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  citySub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  tempBig: {
    ...typography.bigHeading,
    fontSize: 44,
    lineHeight: 50,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  weatherLabel: {
    ...typography.h3,
    color: colors.accentCyan,
    marginTop: 2,
  },
  feelsLike: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  heroIconWrap: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  teleCard: {
    width: '48.5%',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  teleVal: {
    ...typography.h2,
    color: colors.textPrimary,
    marginTop: 4,
  },
  teleLbl: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  sunCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  sunCol: {
    alignItems: 'center',
    gap: 4,
  },
  sunVal: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  sunLbl: {
    ...typography.small,
    color: colors.textMuted,
  },
  sectionCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    ...typography.subHeading,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    marginBottom: spacing.md,
  },
  hourItem: {
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    marginRight: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hourTime: {
    ...typography.small,
    color: colors.textSecondary,
  },
  hourTemp: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dayName: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    width: 60,
  },
  dayMid: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayCond: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  dayTemps: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '600',
  },
});
