import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
  EventType,
} from '@notifee/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RemoteMessage } from '@react-native-firebase/messaging';
import { Platform } from 'react-native';
import RNCallKeep from 'react-native-callkeep';
import type { CallType, IncomingCallPayload } from '../types/models';

export const INCOMING_CALL_CHANNEL_ID = 'connectcall_incoming_calls';
export const ONGOING_CALL_CHANNEL_ID = 'connectcall_ongoing_call';
const PENDING_CALL_ACTION_KEY = '@connectcall/pending_call_action';

export interface PendingCallAction {
  action: 'incoming' | 'accept' | 'reject';
  payload: IncomingCallPayload;
  receivedAt: number;
}

let callKeepConfigured = false;
let channelsCreated = false;

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsCreated) {
    return;
  }

  await notifee.createChannel({
    id: INCOMING_CALL_CHANNEL_ID,
    name: 'Incoming Calls',
    description: 'High-priority audio and video call alerts',
    importance: AndroidImportance.HIGH,
    sound: 'default',
    vibration: true,
    vibrationPattern: [300, 500, 300, 500],
    visibility: AndroidVisibility.PUBLIC,
    bypassDnd: true,
  });

  await notifee.createChannel({
    id: ONGOING_CALL_CHANNEL_ID,
    name: 'Ongoing Calls',
    description: 'Active ConnectCall session indicator',
    importance: AndroidImportance.LOW,
    visibility: AndroidVisibility.PUBLIC,
  });

  channelsCreated = true;
}

export async function setupCallKeep(enableNativeUi = true): Promise<boolean> {
  if (callKeepConfigured || !enableNativeUi) {
    return callKeepConfigured;
  }

  try {
    await RNCallKeep.setup({
      ios: {
        appName: 'ConnectCall',
        supportsVideo: true,
      },
      android: {
        alertTitle: 'Phone Account Permission',
        alertDescription: 'ConnectCall needs call integration permissions to handle incoming calls.',
        cancelButton: 'Cancel',
        okButton: 'Allow',
        additionalPermissions: [],
        selfManaged: true,
        foregroundService: {
          channelId: ONGOING_CALL_CHANNEL_ID,
          channelName: 'ConnectCall Active Call',
          notificationTitle: 'ConnectCall call in progress',
        },
      },
    });
    RNCallKeep.setAvailable(true);
    callKeepConfigured = true;
    return true;
  } catch (err) {
    console.warn('[notificationService] CallKeep setup warning:', err);
    return false;
  }
}

export function parseIncomingCallFromMessage(
  remoteMessage: RemoteMessage,
): IncomingCallPayload | null {
  const data = remoteMessage.data;
  if (!data || data.type !== 'INCOMING_CALL' || !data.callId || !data.callerId) {
    return null;
  }

  return {
    callId: String(data.callId),
    callerId: String(data.callerId),
    callerName: String(data.callerName ?? data.callerPhone ?? 'Unknown Caller'),
    callerPhone: String(data.callerPhone ?? ''),
    callerPhotoURL: data.callerPhotoURL ? String(data.callerPhotoURL) : null,
    callType: data.callType === 'video' ? 'video' : 'audio',
    timestamp: Number(data.timestamp ?? Date.now()),
  };
}

export async function displayIncomingCallAlert(
  payload: IncomingCallPayload,
  useNativeCallKeep = true,
): Promise<void> {
  await ensureNotificationChannels();

  const callTypeLabel = payload.callType === 'video' ? 'Incoming Video Call' : 'Incoming Audio Call';

  // Persist pending incoming call so killed/cold-started app can hydrate immediately
  await savePendingCallAction({
    action: 'incoming',
    payload,
    receivedAt: Date.now(),
  });

  if (useNativeCallKeep && callKeepConfigured) {
    try {
      RNCallKeep.displayIncomingCall(
        payload.callId,
        payload.callerPhone || payload.callerName,
        payload.callerName,
        'number',
        payload.callType === 'video',
      );
    } catch (err) {
      console.warn('[notificationService] RNCallKeep.displayIncomingCall error:', err);
    }
  }

  await notifee.displayNotification({
    id: payload.callId,
    title: payload.callerName,
    body: `${callTypeLabel} • ${payload.callerPhone}`,
    data: {
      type: 'INCOMING_CALL',
      callId: payload.callId,
      callerId: payload.callerId,
      callerName: payload.callerName,
      callerPhone: payload.callerPhone,
      callerPhotoURL: payload.callerPhotoURL ?? '',
      callType: payload.callType,
      timestamp: String(payload.timestamp),
    },
    android: {
      channelId: INCOMING_CALL_CHANNEL_ID,
      category: AndroidCategory.CALL,
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      ongoing: true,
      autoCancel: false,
      loopSound: true,
      pressAction: {
        id: 'default',
        launchActivity: 'default',
      },
      fullScreenAction: {
        id: 'default',
        launchActivity: 'default',
      },
      actions: [
        {
          title: 'Decline',
          pressAction: { id: 'reject_call' },
        },
        {
          title: 'Accept',
          pressAction: { id: 'accept_call', launchActivity: 'default' },
        },
      ],
    },
  });
}

export async function dismissIncomingCallAlert(callId: string): Promise<void> {
  try {
    await notifee.cancelNotification(callId);
  } catch {
    // Ignore if already dismissed
  }
}

/** Without this Android treats the call as still ringing and ends it after a while. */
export function markNativeCallActive(callId: string): void {
  if (callKeepConfigured) {
    try {
      RNCallKeep.setCurrentCallActive(callId);
    } catch {
      // Telecom integration is optional
    }
  }
}

/** Must run for every finished call, or Android keeps a dead call that blocks the next one. */
export function endNativeCall(callId: string): void {
  if (callKeepConfigured) {
    try {
      RNCallKeep.endCall(callId);
    } catch {
      // Ignore if not registered
    }
  }
}

export async function startOngoingCallNotification(
  callId: string,
  peerName: string,
  callType: CallType,
): Promise<void> {
  try {
    await ensureNotificationChannels();

    await notifee.displayNotification({
      id: `ongoing_${callId}`,
      title: peerName,
      body: callType === 'video' ? 'Video call in progress' : 'Audio call in progress',
      android: {
        channelId: ONGOING_CALL_CHANNEL_ID,
        asForegroundService: false,
        ongoing: true,
        category: AndroidCategory.CALL,
        pressAction: {
          id: 'default',
          launchActivity: 'default',
        },
      },
    });
  } catch (err) {
    console.warn('[notificationService] startOngoingCallNotification warning:', err);
  }
}

export async function stopOngoingCallNotification(callId?: string): Promise<void> {
  try {
    await notifee.stopForegroundService();
    if (callId) {
      await notifee.cancelNotification(`ongoing_${callId}`);
    }
  } catch {
    // Foreground service may not be running
  }
}

const pendingActionListeners = new Set<() => void>();

/** Notifies when a notification action was saved while the app was already running. */
export function onPendingCallAction(listener: () => void): () => void {
  pendingActionListeners.add(listener);
  return () => {
    pendingActionListeners.delete(listener);
  };
}

// Runs storage steps one after another, so reading an old "incoming" entry can never
// delete an "accept" that is saved at the same moment
let pendingActionQueue: Promise<unknown> = Promise.resolve();
function enqueuePendingAction<T>(step: () => Promise<T>): Promise<T> {
  const run = pendingActionQueue.then(step, step);
  pendingActionQueue = run.catch(() => {});
  return run;
}

export async function savePendingCallAction(action: PendingCallAction): Promise<void> {
  await enqueuePendingAction(() =>
    AsyncStorage.setItem(PENDING_CALL_ACTION_KEY, JSON.stringify(action)),
  );
  if (action.action === 'accept') {
    pendingActionListeners.forEach(listener => listener());
  }
}

export async function consumePendingCallAction(): Promise<PendingCallAction | null> {
  try {
    const raw = await enqueuePendingAction(async () => {
      const value = await AsyncStorage.getItem(PENDING_CALL_ACTION_KEY);
      if (value) {
        await AsyncStorage.removeItem(PENDING_CALL_ACTION_KEY);
      }
      return value;
    });
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as PendingCallAction;
    // Expire stale incoming call actions older than 55 seconds
    if (Date.now() - parsed.receivedAt > 55_000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingCallAction(): Promise<void> {
  await enqueuePendingAction(() => AsyncStorage.removeItem(PENDING_CALL_ACTION_KEY));
}

/**
 * Registers headless/background handlers for FCM & Notifee so calls arriving when
 * the app is killed or backgrounded wake the device and show full-screen controls.
 */
export function registerBackgroundCallHandlers(
  onStatusUpdateRemote: (callId: string, status: string) => Promise<void>,
): void {
  notifee.onBackgroundEvent(async ({ type, detail }) => {
    const data = detail.notification?.data;
    if (!data?.callId) {
      return;
    }

    const payload: IncomingCallPayload = {
      callId: String(data.callId),
      callerId: String(data.callerId ?? ''),
      callerName: String(data.callerName ?? 'Unknown Caller'),
      callerPhone: String(data.callerPhone ?? ''),
      callerPhotoURL: data.callerPhotoURL ? String(data.callerPhotoURL) : null,
      callType: data.callType === 'video' ? 'video' : 'audio',
      timestamp: Number(data.timestamp ?? Date.now()),
    };

    if (type === EventType.ACTION_PRESS) {
      if (detail.pressAction?.id === 'accept_call') {
        await dismissIncomingCallAlert(payload.callId);
        await savePendingCallAction({
          action: 'accept',
          payload,
          receivedAt: Date.now(),
        });
      } else if (detail.pressAction?.id === 'reject_call') {
        await dismissIncomingCallAlert(payload.callId);
        endNativeCall(payload.callId);
        await clearPendingCallAction();
        await onStatusUpdateRemote(payload.callId, 'rejected');
      }
    }
  });
}
