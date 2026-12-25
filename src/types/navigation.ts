import type { CallType, IncomingCallPayload } from './models';

export type MainTabParamList = {
  Home: undefined;
  Chats: undefined;
  Contacts: undefined;
  Pedometer: undefined;
  Weather: undefined;
};

export type RootStackParamList = {
  Splash: undefined;
  Login: undefined;
  OtpVerification: {
    phoneNumber: string;
    displayName?: string;
  };
  ProfileSetup: {
    phoneNumber: string;
    isEditing?: boolean;
  };
  MainTabs: undefined;
  RecentCalls: undefined;
  Settings: undefined;
  PhotoGallery: undefined;
  SearchUsers: undefined;
  SnakeGame: undefined;
  BikeRace: undefined;
  CarRace: undefined;
  Chat: {
    peer: {
      uid: string;
      displayName: string;
      phoneNumber: string;
      photoURL: string | null;
      isOnline?: boolean;
      lastSeen?: number;
    };
  };
  UserProfile: {
    uid: string;
  };
  IncomingCall: {
    payload: IncomingCallPayload;
    autoAccept?: boolean;
  };
  AudioCall: {
    callId: string;
    peerUid: string;
    peerName: string;
    peerPhone: string;
    peerPhotoURL: string | null;
    isCaller: boolean;
  };
  VideoCall: {
    callId: string;
    peerUid: string;
    peerName: string;
    peerPhone: string;
    peerPhotoURL: string | null;
    isCaller: boolean;
  };
};

export type CallScreenParams = {
  callId: string;
  peerUid: string;
  peerName: string;
  peerPhone: string;
  peerPhotoURL: string | null;
  isCaller: boolean;
  callType: CallType;
};
