import { PermissionsAndroid, Platform } from 'react-native';
import { openSettings } from 'react-native-permissions';
import type { CallType } from '../types/models';

export interface PermissionSummary {
  microphone: boolean;
  camera: boolean;
  notifications: boolean;
  bluetooth: boolean;
}

export async function requestCallPermissions(callType: CallType): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const permissionsToRequest: Array<
    (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS]
  > = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];

  if (callType === 'video') {
    permissionsToRequest.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  }

  if (Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
    permissionsToRequest.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  }

  if (Platform.Version >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
    permissionsToRequest.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }

  const results = await PermissionsAndroid.requestMultiple(permissionsToRequest);

  const micGranted =
    results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
  const camGranted =
    callType === 'audio' ||
    results[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED;

  return micGranted && camGranted;
}

export async function requestInitialAppPermissions(): Promise<PermissionSummary> {
  if (Platform.OS !== 'android') {
    return { microphone: true, camera: true, notifications: true, bluetooth: true };
  }

  const toRequest: Array<
    (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS]
  > = [
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    PermissionsAndroid.PERMISSIONS.CAMERA,
  ];

  if (Platform.Version >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
    toRequest.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }

  if (Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
    toRequest.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  }

  const results = await PermissionsAndroid.requestMultiple(toRequest);

  return {
    microphone:
      results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED,
    camera: results[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED,
    notifications:
      Platform.Version < 33 ||
      results[PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS] ===
        PermissionsAndroid.RESULTS.GRANTED,
    bluetooth:
      Platform.Version < 31 ||
      results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] ===
        PermissionsAndroid.RESULTS.GRANTED,
  };
}

export async function openAppPermissionSettings(): Promise<void> {
  await openSettings();
}
