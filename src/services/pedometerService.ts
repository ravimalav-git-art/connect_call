import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

const PEDOMETER_STORAGE_KEY = 'connectcall_pedometer_v1';

export interface PedometerState {
  dailyGoal: number;
  strideLengthMeters: number;
  history: Record<string, number>; // YYYY-MM-DD -> steps
  activeMinutesByDay: Record<string, number>;
}

const DEFAULT_PEDOMETER_STATE: PedometerState = {
  dailyGoal: 8000,
  strideLengthMeters: 0.76,
  history: {},
  activeMinutesByDay: {},
};

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLast7DayKeys(): Array<{ key: string; label: string }> {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const list: Array<{ key: string; label: string }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    list.push({
      key: getTodayKey(d),
      label: i === 0 ? 'Today' : days[d.getDay()],
    });
  }
  return list;
}

export async function loadPedometerState(): Promise<PedometerState> {
  try {
    const raw = await AsyncStorage.getItem(PEDOMETER_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PEDOMETER_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<PedometerState>;
    return {
      dailyGoal: Number(parsed.dailyGoal) || 8000,
      strideLengthMeters: Number(parsed.strideLengthMeters) || 0.76,
      history: parsed.history || {},
      activeMinutesByDay: parsed.activeMinutesByDay || {},
    };
  } catch {
    return DEFAULT_PEDOMETER_STATE;
  }
}

export async function savePedometerState(state: PedometerState): Promise<void> {
  await AsyncStorage.setItem(PEDOMETER_STORAGE_KEY, JSON.stringify(state)).catch(() => {});
}

export async function requestActivityPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  if (Platform.Version >= 29 && PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION) {
    const status = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION,
    );
    return status === PermissionsAndroid.RESULTS.GRANTED;
  }
  return true;
}

export async function startHardwarePedometer(
  onSteps: (delta: number) => void,
): Promise<{ started: boolean; cleanup: () => void }> {
  const mod = NativeModules.PedometerModule;
  if (!mod) {
    return { started: false, cleanup: () => {} };
  }

  const permitted = await requestActivityPermission();
  if (!permitted) {
    return { started: false, cleanup: () => {} };
  }

  const emitter = new NativeEventEmitter(mod);
  const sub = emitter.addListener('onStepDetected', (evt: { delta?: number }) => {
    const delta = Number(evt?.delta ?? 1);
    if (delta > 0) {
      onSteps(delta);
    }
  });

  const started = Boolean(await mod.startTracking().catch(() => false));
  if (!started) {
    sub.remove();
    return { started: false, cleanup: () => {} };
  }

  return {
    started: true,
    cleanup: () => {
      sub.remove();
      mod.stopTracking().catch(() => {});
    },
  };
}

export function computeStepMetrics(steps: number, strideMeters = 0.76) {
  const safeSteps = Math.max(0, Math.floor(steps));
  const distanceMeters = safeSteps * strideMeters;
  const distanceKm = distanceMeters / 1000;
  const calories = Math.round(safeSteps * 0.042);
  const activeMinutes = Math.round(safeSteps / 105);
  return {
    steps: safeSteps,
    distanceMeters: Math.round(distanceMeters),
    distanceKm: distanceKm.toFixed(2),
    calories,
    activeMinutes,
  };
}
