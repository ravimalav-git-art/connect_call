import notifee, { EventType } from '@notifee/react-native';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Alert, AppState, NativeModules, Platform } from 'react-native';
import RNCallKeep from 'react-native-callkeep';
import { ENV } from '../config/env';
import { navigateTo, navigationRef, replaceTo } from '../navigation/navigationRef';
import {
  initiateCallServer,
  realtimeHub,
  updateCallStatusServer,
} from '../services/localServerService';
import {
  clearPendingCallAction,
  consumePendingCallAction,
  dismissIncomingCallAlert,
  displayIncomingCallAlert,
  endNativeCall,
  ensureNotificationChannels,
  markNativeCallActive,
  onPendingCallAction,
  setupCallKeep,
  startOngoingCallNotification,
  stopOngoingCallNotification,
} from '../services/notificationService';
import { requestCallPermissions } from '../services/permissionsService';
import { webrtcService } from '../services/webrtcService';
import type { CallStatus, CallType, IncomingCallPayload } from '../types/models';
import { useAuth } from './AuthContext';

interface ActiveCallMeta {
  callId: string;
  peerUid: string;
  peerName: string;
  peerPhone: string;
  peerPhotoURL: string | null;
  callType: CallType;
  isCaller: boolean;
}

interface CallContextValue {
  incomingCall: IncomingCallPayload | null;
  activeCall: ActiveCallMeta | null;
  callStatus: CallStatus | null;
  startCall: (params: {
    calleeUid?: string;
    calleePhone?: string;
    peerName: string;
    peerPhone: string;
    peerPhotoURL: string | null;
    callType: CallType;
  }) => Promise<void>;
  acceptIncomingCall: (payload: IncomingCallPayload) => Promise<void>;
  rejectIncomingCall: (payload: IncomingCallPayload) => Promise<void>;
  endActiveCall: (status?: CallStatus) => Promise<void>;
}

const CallContext = createContext<CallContextValue | undefined>(undefined);

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, settings } = useAuth();
  const [incomingCall, setIncomingCall] = useState<IncomingCallPayload | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallMeta | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus | null>(null);

  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const incomingRef = useRef<IncomingCallPayload | null>(null);
  const activeCallRef = useRef<ActiveCallMeta | null>(null);

  const acceptingCallIdRef = useRef<string | null>(null);
  const finishedCallIdsRef = useRef(new Set<string>());

  // The refs are the source of truth: events can arrive before React re-renders
  const updateIncomingCall = useCallback((next: IncomingCallPayload | null) => {
    incomingRef.current = next;
    setIncomingCall(next);
  }, []);
  const updateActiveCall = useCallback((next: ActiveCallMeta | null) => {
    activeCallRef.current = next;
    setActiveCall(next);
  }, []);

  const clearRingTimer = useCallback(() => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
  }, []);

  const routeToCallScreen = useCallback((meta: ActiveCallMeta, replace = false) => {
    const screenName = meta.callType === 'video' ? 'VideoCall' : 'AudioCall';
    const params = {
      callId: meta.callId,
      peerUid: meta.peerUid,
      peerName: meta.peerName,
      peerPhone: meta.peerPhone,
      peerPhotoURL: meta.peerPhotoURL,
      isCaller: meta.isCaller,
    };
    if (replace) {
      replaceTo(screenName, params);
    } else {
      navigateTo(screenName, params);
    }
  }, []);

  /** Clears all local state of a call, whoever ended it. Safe to call more than once. */
  const finishCall = useCallback(
    async (callId: string, status: CallStatus) => {
      finishedCallIdsRef.current.add(callId);
      if (incomingRef.current?.callId === callId) {
        updateIncomingCall(null);
      }
      if (activeCallRef.current?.callId === callId) {
        clearRingTimer();
        updateActiveCall(null);
        setCallStatus(status);
      }
      // After the refs are cleared, so the resulting endCall event is ignored
      endNativeCall(callId);
      if (Platform.OS === 'android') {
        NativeModules.CallBridgeModule?.stopIncomingAlert?.();
      }
      await clearPendingCallAction().catch(() => {});
      await dismissIncomingCallAlert(callId);
      await stopOngoingCallNotification(callId);
    },
    [clearRingTimer, updateActiveCall, updateIncomingCall],
  );

  /** The only way a call gets answered: in-app button, notification or Bluetooth headset. */
  const acceptIncomingCall = useCallback(
    async (payload: IncomingCallPayload) => {
      const { callId } = payload;
      if (!profile || finishedCallIdsRef.current.has(callId)) {
        return;
      }
      if (activeCallRef.current || acceptingCallIdRef.current === callId) {
        return;
      }

      acceptingCallIdRef.current = callId;
      try {
        const granted = await requestCallPermissions(payload.callType).catch(() => false);
        // The caller may have hung up while the permission dialog was open
        if (finishedCallIdsRef.current.has(callId)) {
          return;
        }
        if (!granted) {
          updateIncomingCall(payload);
          navigateTo('IncomingCall', { payload });
          Alert.alert(
            'Permissions Required',
            `NEXORA needs ${payload.callType === 'video' ? 'Camera and Microphone' : 'Microphone'} permission to answer this call.`,
          );
          return;
        }

        const meta: ActiveCallMeta = {
          callId,
          peerUid: payload.callerId,
          peerName: payload.callerName,
          peerPhone: payload.callerPhone,
          peerPhotoURL: payload.callerPhotoURL,
          callType: payload.callType,
          isCaller: false,
        };
        updateIncomingCall(null);
        updateActiveCall(meta);
        setCallStatus('accepted');
        routeToCallScreen(meta, true);
        markNativeCallActive(callId);

        if (Platform.OS === 'android') {
          NativeModules.CallBridgeModule?.stopIncomingAlert?.();
        }
        await clearPendingCallAction().catch(() => {});
        await dismissIncomingCallAlert(callId);
        await startOngoingCallNotification(callId, meta.peerName, meta.callType);
        if (finishedCallIdsRef.current.has(callId)) {
          await stopOngoingCallNotification(callId);
        }
      } finally {
        acceptingCallIdRef.current = null;
      }
    },
    [profile, routeToCallScreen, updateActiveCall, updateIncomingCall],
  );

  const handleIncomingPayload = useCallback(
    async (payload: IncomingCallPayload, autoAccept = false) => {
      const { callId } = payload;
      if (!profile || finishedCallIdsRef.current.has(callId)) {
        return;
      }

      const active = activeCallRef.current;
      if (active) {
        // A late event for the call we are already on must not reopen the ringing screen
        if (active.callId !== callId) {
          finishedCallIdsRef.current.add(callId);
          await dismissIncomingCallAlert(callId);
          endNativeCall(callId);
          await updateCallStatusServer({
            callId,
            uid: profile.uid,
            status: 'busy',
          }).catch(() => {});
        }
        return;
      }
      if (acceptingCallIdRef.current === callId) {
        return;
      }

      if (autoAccept) {
        await acceptIncomingCall(payload);
        return;
      }
      updateIncomingCall(payload);
      navigateTo('IncomingCall', { payload });
    },
    [profile, acceptIncomingCall, updateIncomingCall],
  );

  const rejectIncomingCall = useCallback(
    async (payload: IncomingCallPayload) => {
      await finishCall(payload.callId, 'rejected');
      if (profile) {
        await updateCallStatusServer({
          callId: payload.callId,
          uid: profile.uid,
          status: 'rejected',
        }).catch(() => {});
      }
    },
    [profile, finishCall],
  );

  const endActiveCall = useCallback(
    async (status: CallStatus = 'ended') => {
      const current = activeCallRef.current;
      const peerNotified = await webrtcService.hangUp(status);
      if (!current) {
        return;
      }
      await finishCall(current.callId, status);
      // WebRTC may already have shut down after an error; the other phone must still know
      if (!peerNotified && profile) {
        await updateCallStatusServer({
          callId: current.callId,
          uid: profile.uid,
          status,
        }).catch(() => {});
      }
    },
    [profile, finishCall],
  );

  useEffect(() => {
    ensureNotificationChannels();
    setupCallKeep(settings.nativeCallUiEnabled);

    const checkPending = async () => {
      if (!profile) {
        return;
      }
      if (Platform.OS === 'android' && NativeModules.CallBridgeModule?.consumePendingCallAction) {
        try {
          const rawNative = await NativeModules.CallBridgeModule.consumePendingCallAction();
          if (rawNative) {
            const parsedNative = JSON.parse(rawNative) as {
              action?: 'incoming' | 'accept';
              receivedAt?: number;
              payload?: IncomingCallPayload;
            };
            if (
              parsedNative?.payload?.callId &&
              Date.now() - Number(parsedNative.receivedAt || 0) < 65_000
            ) {
              await handleIncomingPayload(
                parsedNative.payload,
                parsedNative.action === 'accept',
              );
              return;
            }
          }
        } catch {
          // Fallback to Notifee queue
        }
      }
      const pending = await consumePendingCallAction();
      if (pending) {
        await handleIncomingPayload(pending.payload, pending.action === 'accept');
      }
    };

    checkPending();

    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        checkPending();
      }
    });

    // Accept tapped on the notification: it is saved only after the app is already open
    const unsubPending = onPendingCallAction(() => {
      if (AppState.currentState === 'active') {
        checkPending();
      }
    });

    return () => {
      appStateSub.remove();
      unsubPending();
    };
  }, [profile, settings.nativeCallUiEnabled, handleIncomingPayload]);

  // Real-time WebSocket + Notifee + CallKeep listeners
  useEffect(() => {
    if (!profile) {
      return;
    }

    const unsubWs = realtimeHub.subscribe(async (event, data) => {
      if (event === 'incoming_call' && data?.callId) {
        const payload: IncomingCallPayload = {
          callId: String(data.callId),
          callerId: String(data.callerId ?? ''),
          callerName: String(data.callerName ?? 'Unknown Caller'),
          callerPhone: String(data.callerPhone ?? ''),
          callerPhotoURL: data.callerPhotoURL ? String(data.callerPhotoURL) : null,
          callType: data.callType === 'video' ? 'video' : 'audio',
          timestamp: Number(data.timestamp ?? Date.now()),
        };
        if (AppState.currentState !== 'active') {
          await displayIncomingCallAlert(payload, settings.nativeCallUiEnabled);
        }
        await handleIncomingPayload(payload);
      } else if (event === 'call_status' && data?.callId) {
        const targetId = String(data.callId);
        const st = String(data.status ?? '');
        if (st === 'accepted' || st === 'connected') {
          if (activeCallRef.current?.callId === targetId) {
            clearRingTimer();
            setCallStatus(st as CallStatus);
            markNativeCallActive(targetId);
          }
        } else if (
          st === 'cancelled' ||
          st === 'missed' ||
          st === 'ended' ||
          st === 'rejected' ||
          st === 'busy' ||
          st === 'failed'
        ) {
          const wasRinging = incomingRef.current?.callId === targetId;
          await finishCall(targetId, st as CallStatus);
          if (
            wasRinging &&
            navigationRef.isReady() &&
            navigationRef.getCurrentRoute()?.name === 'IncomingCall' &&
            navigationRef.canGoBack()
          ) {
            navigationRef.goBack();
          }
        }
      }
    });

    const unsubNotifeeForeground = notifee.onForegroundEvent(async ({ type, detail }) => {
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
          await handleIncomingPayload(payload, true);
        } else if (detail.pressAction?.id === 'reject_call') {
          await rejectIncomingCall(payload);
          if (
            navigationRef.isReady() &&
            navigationRef.getCurrentRoute()?.name === 'IncomingCall' &&
            navigationRef.canGoBack()
          ) {
            navigationRef.goBack();
          }
        }
      } else if (type === EventType.PRESS) {
        await handleIncomingPayload(payload, false);
      }
    });

    const answerSub = RNCallKeep.addEventListener('answerCall', async ({ callUUID }) => {
      const current = incomingRef.current;
      if (current && current.callId === callUUID) {
        await handleIncomingPayload(current, true);
      }
    });

    const endSub = RNCallKeep.addEventListener('endCall', async ({ callUUID }) => {
      const ringing = incomingRef.current;
      if (ringing?.callId === callUUID) {
        await rejectIncomingCall(ringing);
        if (
          navigationRef.isReady() &&
          navigationRef.getCurrentRoute()?.name === 'IncomingCall' &&
          navigationRef.canGoBack()
        ) {
          navigationRef.goBack();
        }
      } else if (activeCallRef.current?.callId === callUUID) {
        await endActiveCall('ended');
      }
    });

    const showUiSub = RNCallKeep.addEventListener('showIncomingCallUi', () => {
      if (incomingRef.current) {
        navigateTo('IncomingCall', { payload: incomingRef.current });
      }
    });

    return () => {
      unsubWs();
      unsubNotifeeForeground();
      answerSub.remove();
      endSub.remove();
      showUiSub.remove();
    };
  }, [
    profile,
    settings.nativeCallUiEnabled,
    handleIncomingPayload,
    rejectIncomingCall,
    endActiveCall,
    finishCall,
    clearRingTimer,
  ]);

  const startCall = useCallback(
    async (params: {
      calleeUid?: string;
      calleePhone?: string;
      peerName: string;
      peerPhone: string;
      peerPhotoURL: string | null;
      callType: CallType;
    }) => {
      if (!profile) {
        Alert.alert('Not signed in', 'Please sign in to place calls.');
        return;
      }

      if (activeCallRef.current) {
        Alert.alert('Call in progress', 'Please end your current call first.');
        return;
      }

      const granted = await requestCallPermissions(params.callType);
      if (!granted) {
        Alert.alert(
          'Permissions Required',
          `NEXORA needs ${params.callType === 'video' ? 'Camera and Microphone' : 'Microphone'} permission to place this call.`,
        );
        return;
      }

      try {
        const result = await initiateCallServer({
          callerUid: profile.uid,
          calleeUid: params.calleeUid,
          calleePhone: params.calleePhone,
          callType: params.callType,
        });

        if (result.status === 'busy') {
          Alert.alert('User Busy', `${result.callee.displayName} is currently on another call.`);
          return;
        }

        const meta: ActiveCallMeta = {
          callId: result.callId,
          peerUid: result.callee.uid,
          peerName: result.callee.displayName || params.peerName,
          peerPhone: result.callee.phoneNumber || params.peerPhone,
          peerPhotoURL: result.callee.photoURL ?? params.peerPhotoURL,
          callType: params.callType,
          isCaller: true,
        };

        updateActiveCall(meta);
        setCallStatus('ringing');
        startOngoingCallNotification(meta.callId, meta.peerName, meta.callType).catch(
          () => {},
        );

        if (settings.nativeCallUiEnabled) {
          try {
            RNCallKeep.startCall(
              meta.callId,
              meta.peerPhone || meta.peerName,
              meta.peerName,
              'number',
              meta.callType === 'video',
            );
          } catch {
            // Optional Telecom integration
          }
        }

        clearRingTimer();
        ringTimeoutRef.current = setTimeout(async () => {
          if (activeCallRef.current?.callId === meta.callId) {
            await endActiveCall('missed');
          }
        }, ENV.callRingTimeoutMs);

        routeToCallScreen(meta);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to initiate call';
        Alert.alert('Call Failed', message);
      }
    },
    [
      profile,
      settings.nativeCallUiEnabled,
      clearRingTimer,
      endActiveCall,
      routeToCallScreen,
      updateActiveCall,
    ],
  );

  return (
    <CallContext.Provider
      value={{
        incomingCall,
        activeCall,
        callStatus,
        startCall,
        acceptIncomingCall,
        rejectIncomingCall,
        endActiveCall,
      }}>
      {children}
    </CallContext.Provider>
  );
};

export function useCall(): CallContextValue {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error('useCall must be used inside CallProvider');
  }
  return ctx;
}
