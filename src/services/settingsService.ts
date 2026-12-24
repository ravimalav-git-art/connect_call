import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppSettings } from '../types/models';

const SETTINGS_STORAGE_KEY = '@connectcall/settings_v2';

export const DEFAULT_SETTINGS: AppSettings = {
  ringtoneEnabled: true,
  vibrationEnabled: true,
  speakerByDefaultVideo: true,
  showOnlineStatus: true,
  nativeCallUiEnabled: false,
};

export async function loadAppSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}
