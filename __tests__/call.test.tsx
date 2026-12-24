import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Alert, AppState } from 'react-native';
import RNCallKeep from 'react-native-callkeep';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { CallProvider, useCall } from '../src/context/CallContext';
import { navigateTo, replaceTo } from '../src/navigation/navigationRef';
import { realtimeHub, updateCallStatusServer } from '../src/services/localServerService';
import {
  consumePendingCallAction,
  savePendingCallAction,
} from '../src/services/notificationService';
import { requestCallPermissions } from '../src/services/permissionsService';
import { webrtcService } from '../src/services/webrtcService';
import type { IncomingCallPayload } from '../src/types/models';

jest.mock('../src/context/AuthContext', () => {
  const value = {
    profile: { uid: 'me', displayName: 'Me', phoneNumber: '+911111111111' },
    settings: { nativeCallUiEnabled: true },
  };
  return { useAuth: () => value };
});
jest.mock('../src/navigation/navigationRef', () => ({
  navigateTo: jest.fn(),
  replaceTo: jest.fn(),
  navigationRef: { isReady: () => false },
}));
jest.mock('../src/services/permissionsService', () => ({ requestCallPermissions: jest.fn() }));
jest.mock('../src/services/localServerService', () => {
  const handlers = new Set<any>();
  return {
    initiateCallServer: jest.fn(),
    updateCallStatusServer: jest.fn(async () => undefined),
    realtimeHub: {
      subscribe: (fn: unknown) => {
        handlers.add(fn);
        return () => handlers.delete(fn);
      },
      emit: (event: string, data: unknown) => handlers.forEach(fn => fn(event, data)),
    },
  };
});
jest.mock('../src/services/webrtcService', () => ({
  webrtcService: { hangUp: jest.fn(async () => false) },
}));

let call: ReturnType<typeof useCall>;
const Probe = () => {
  call = useCall();
  return null;
};

let seq = 0;
let payload: IncomingCallPayload;
let tree: ReactTestRenderer.ReactTestRenderer;
const store = new Map<string, string>();
const flush = () => act(async () => new Promise<void>(resolve => setTimeout(resolve, 10)));
const ring = async () => {
  await act(async () => realtimeHub.emit('incoming_call', payload));
  await flush();
};

beforeEach(async () => {
  jest.clearAllMocks();
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  store.clear();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async k => store.get(k) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k, v) => store.set(k, v));
  (AsyncStorage.removeItem as jest.Mock).mockImplementation(async k => store.delete(k));
  (requestCallPermissions as jest.Mock).mockResolvedValue(true);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  seq += 1;
  payload = {
    callId: `call_${seq}`,
    callerId: 'peer',
    callerName: 'Peer',
    callerPhone: '+912222222222',
    callerPhotoURL: null,
    callType: 'video',
    timestamp: Date.now(),
  };
  await act(async () => {
    tree = ReactTestRenderer.create(
      <CallProvider>
        <Probe />
      </CallProvider>,
    );
  });
  await flush();
});

afterEach(async () => {
  await act(async () => tree.unmount());
});

test('answering opens the video call once and tells Android the call is active', async () => {
  await ring();
  await act(async () => {
    await Promise.all([call.acceptIncomingCall(payload), call.acceptIncomingCall(payload)]);
  });
  expect(call.activeCall?.callId).toBe(payload.callId);
  expect(call.incomingCall).toBeNull();
  expect(replaceTo).toHaveBeenCalledTimes(1);
  expect(replaceTo).toHaveBeenCalledWith('VideoCall', expect.anything());
  expect(RNCallKeep.setCurrentCallActive).toHaveBeenCalledWith(payload.callId);
});

test('a repeated ring event does not cover the running call', async () => {
  await ring();
  await act(async () => call.acceptIncomingCall(payload));
  (navigateTo as jest.Mock).mockClear();
  await ring();
  expect(navigateTo).not.toHaveBeenCalled();
  expect(call.activeCall?.callId).toBe(payload.callId);
  expect(updateCallStatusServer).not.toHaveBeenCalled();
});

test('Accept on the notification answers even if it is saved after the app opened', async () => {
  await act(async () =>
    savePendingCallAction({ action: 'accept', payload, receivedAt: Date.now() }),
  );
  await flush();
  expect(call.activeCall?.callId).toBe(payload.callId);
});

test('reading an old pending action never deletes a new accept', async () => {
  await act(async () => tree.unmount());
  await savePendingCallAction({ action: 'incoming', payload, receivedAt: Date.now() });
  const first = consumePendingCallAction();
  const saved = savePendingCallAction({ action: 'accept', payload, receivedAt: Date.now() });
  await Promise.all([first, saved]);
  expect((await first)?.action).toBe('incoming');
  expect((await consumePendingCallAction())?.action).toBe('accept');
});

test('without permission the ringing screen stays and the reason is shown', async () => {
  (requestCallPermissions as jest.Mock).mockResolvedValue(false);
  await ring();
  await act(async () => call.acceptIncomingCall(payload));
  expect(call.activeCall).toBeNull();
  expect(call.incomingCall?.callId).toBe(payload.callId);
  expect(Alert.alert).toHaveBeenCalled();
});

test('a call cancelled during the permission dialog is not opened', async () => {
  let allow: (granted: boolean) => void = () => {};
  (requestCallPermissions as jest.Mock).mockReturnValue(
    new Promise(resolve => {
      allow = resolve;
    }),
  );
  await ring();
  await act(async () => {
    const accepting = call.acceptIncomingCall(payload);
    realtimeHub.emit('call_status', { callId: payload.callId, status: 'cancelled' });
    allow(true);
    await accepting;
  });
  expect(call.activeCall).toBeNull();
  expect(replaceTo).not.toHaveBeenCalled();
});

test('when the other side hangs up, Android and the next call are freed', async () => {
  await ring();
  await act(async () => call.acceptIncomingCall(payload));
  await act(async () =>
    realtimeHub.emit('call_status', { callId: payload.callId, status: 'ended' }),
  );
  await flush();
  expect(call.activeCall).toBeNull();
  expect(RNCallKeep.endCall).toHaveBeenCalledWith(payload.callId);
});

test('hanging up tells the other phone even if WebRTC already stopped', async () => {
  await ring();
  await act(async () => call.acceptIncomingCall(payload));
  await act(async () => call.endActiveCall('ended'));
  expect(webrtcService.hangUp).toHaveBeenCalledWith('ended');
  expect(updateCallStatusServer).toHaveBeenCalledWith({
    callId: payload.callId,
    uid: 'me',
    status: 'ended',
  });
  expect(call.activeCall).toBeNull();
});
