import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export interface AppInfo {
  versionCode: number;
  versionName: string;
  /** GitHub "owner/repo" that hosts the releases. Empty in local builds. */
  updateRepo: string;
  /** True in builds without Firebase, which log in without OTP. */
  testLogin?: boolean;
}

export interface UpdateInfo {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  notes: string;
}

export const DEFAULT_UPDATE_REPO = 'ravimalav-git-art/connect_call';

const native = NativeModules.AppUpdateModule;

export async function getAppInfo(): Promise<AppInfo | null> {
  if (Platform.OS !== 'android' || !native) {
    return null;
  }
  const info = (await native.getAppInfo()) as AppInfo | null;
  if (!info) {
    return null;
  }
  return {
    ...info,
    updateRepo: info.updateRepo || DEFAULT_UPDATE_REPO,
  };
}

/** Returns the release described by version.json, or null if it is not newer than this app. */
export function parseUpdateManifest(manifest: any, app: AppInfo): UpdateInfo | null {
  const versionCode = Number(manifest?.versionCode);
  const apkUrl = String(manifest?.apkUrl ?? '');
  if (
    !Number.isInteger(versionCode) ||
    !apkUrl
      .toLowerCase()
      .startsWith(`https://github.com/${app.updateRepo.toLowerCase()}/releases/download/`)
  ) {
    throw new Error('The update information is invalid.');
  }
  if (versionCode <= app.versionCode) {
    return null;
  }
  return {
    versionCode,
    versionName: String(manifest.versionName ?? versionCode),
    apkUrl,
    notes: String(manifest.notes ?? '').trim(),
  };
}

export async function fetchAvailableUpdate(app: AppInfo): Promise<UpdateInfo | null> {
  const repo = app.updateRepo || DEFAULT_UPDATE_REPO;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(
      `https://github.com/${repo}/releases/latest/download/version.json?t=${Date.now()}`,
      {
        signal: controller.signal,
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      },
    );
    if (!res.ok) {
      throw new Error(`Could not check for updates (HTTP ${res.status}).`);
    }
    return parseUpdateManifest(await res.json(), { ...app, updateRepo: repo });
  } finally {
    clearTimeout(timer);
  }
}

export function canInstallUpdates(): Promise<boolean> {
  return native.canInstall();
}

export function openInstallSettings(): Promise<void> {
  return native.openInstallSettings();
}

export async function downloadUpdate(
  url: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  const sub = new NativeEventEmitter(native).addListener('onUpdateProgress', percent =>
    onProgress(Number(percent)),
  );
  try {
    await native.download(url);
  } finally {
    sub.remove();
  }
}

export function installUpdate(): Promise<void> {
  return native.install();
}
