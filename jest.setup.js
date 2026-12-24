/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({ name: '[DEFAULT]' })),
}));

jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(() => ({})),
  onAuthStateChanged: jest.fn((_auth, cb) => {
    cb(null);
    return jest.fn();
  }),
  signInWithPhoneNumber: jest.fn(),
  signOut: jest.fn(async () => undefined),
}));

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: jest.fn(() => ({})),
  collection: jest.fn(() => ({})),
  doc: jest.fn(() => ({})),
  query: jest.fn(() => ({})),
  where: jest.fn(() => ({})),
  orderBy: jest.fn(() => ({})),
  limit: jest.fn(() => ({})),
  getDoc: jest.fn(async () => ({ exists: () => false, data: () => undefined })),
  getDocs: jest.fn(async () => ({ forEach: jest.fn() })),
  setDoc: jest.fn(async () => undefined),
  updateDoc: jest.fn(async () => undefined),
  deleteDoc: jest.fn(async () => undefined),
  addDoc: jest.fn(async () => ({})),
  onSnapshot: jest.fn(() => jest.fn()),
  arrayUnion: jest.fn(),
  arrayRemove: jest.fn(),
}));

jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: jest.fn(() => ({})),
  registerDeviceForRemoteMessages: jest.fn(async () => undefined),
  getToken: jest.fn(async () => 'mock-fcm-token'),
  onTokenRefresh: jest.fn(() => jest.fn()),
  onMessage: jest.fn(() => jest.fn()),
  setBackgroundMessageHandler: jest.fn(),
}));

jest.mock('@react-native-firebase/functions', () => ({
  getFunctions: jest.fn(() => ({})),
  httpsCallable: jest.fn(() => jest.fn(async () => ({ data: {} }))),
}));

jest.mock('@react-native-firebase/storage', () => ({
  getStorage: jest.fn(() => ({})),
  ref: jest.fn(() => ({})),
  putFile: jest.fn(async () => undefined),
  getDownloadURL: jest.fn(async () => 'https://example.com/avatar.jpg'),
}));

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn(async () => 'connectcall_incoming_calls'),
    displayNotification: jest.fn(async () => 'notif-id'),
    cancelNotification: jest.fn(async () => undefined),
    stopForegroundService: jest.fn(async () => undefined),
    onForegroundEvent: jest.fn(() => jest.fn()),
    onBackgroundEvent: jest.fn(),
  },
  AndroidCategory: { CALL: 'call' },
  AndroidImportance: { HIGH: 4, LOW: 2 },
  AndroidVisibility: { PUBLIC: 1 },
  EventType: { ACTION_PRESS: 1, PRESS: 2 },
}));

jest.mock('react-native-callkeep', () => ({
  __esModule: true,
  default: {
    setup: jest.fn(async () => true),
    setAvailable: jest.fn(),
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
    displayIncomingCall: jest.fn(),
    startCall: jest.fn(),
    endCall: jest.fn(),
    setCurrentCallActive: jest.fn(),
    setMutedCall: jest.fn(),
  },
}));

jest.mock('react-native-incall-manager', () => ({
  __esModule: true,
  default: {
    start: jest.fn(),
    stop: jest.fn(),
    setKeepScreenOn: jest.fn(),
    setForceSpeakerphoneOn: jest.fn(),
    setMicrophoneMute: jest.fn(),
    startRingtone: jest.fn(),
    stopRingtone: jest.fn(),
    stopRingback: jest.fn(),
  },
}));

jest.mock('react-native-webrtc', () => ({
  RTCPeerConnection: jest.fn(),
  RTCIceCandidate: jest.fn(),
  RTCSessionDescription: jest.fn(),
  MediaStream: jest.fn(),
  RTCView: 'RTCView',
  mediaDevices: { getUserMedia: jest.fn() },
}));

jest.mock('react-native-permissions', () => ({
  openSettings: jest.fn(async () => undefined),
}));

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(async () => ({ didCancel: true })),
  launchImageLibrary: jest.fn(async () => ({ didCancel: true })),
}));

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    FadeInDown: {
      duration: () => ({ delay: () => undefined }),
      delay: () => ({ duration: () => undefined }),
    },
    ZoomIn: { duration: () => undefined },
    Easing: { out: () => () => 0, inOut: () => () => 0, ease: () => 0 },
    useSharedValue: (v: number) => ({ value: v }),
    useAnimatedStyle: () => ({}),
    withDelay: (_d: number, v: number) => v,
    withRepeat: (v: number) => v,
    withSequence: (...args: unknown[]) => args[0],
    withTiming: (v: number) => v,
    withSpring: (v: number) => v,
  };
});

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const pan = { onStart: () => pan, onUpdate: () => pan, onFinalize: () => pan };
  return {
    GestureHandlerRootView: View,
    GestureDetector: ({ children }: { children?: unknown }) => children ?? null,
    Gesture: { Pan: () => pan },
  };
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') {
          return true;
        }
        return (props: Record<string, unknown>) =>
          React.createElement('Icon', { name: String(prop), ...props });
      },
    },
  );
});

jest.mock('react-native-screens', () => ({
  enableScreens: jest.fn(),
  Screen: ({ children }: { children?: unknown }) => children ?? null,
  ScreenContainer: ({ children }: { children?: unknown }) => children ?? null,
}));

jest.mock('react-native-svg', () => {
  const React = require('react');
  const make = (name: string) => (props: Record<string, unknown>) =>
    React.createElement(name, props, props.children);
  return {
    __esModule: true,
    default: make('Svg'),
    Svg: make('Svg'),
    Circle: make('Circle'),
    Path: make('Path'),
    Defs: make('Defs'),
    LinearGradient: make('LinearGradient'),
    Stop: make('Stop'),
    Rect: make('Rect'),
    Line: make('Line'),
  };
});

