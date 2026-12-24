export type CallType = 'audio' | 'video';

export type CallStatus =
  | 'ringing'
  | 'accepted'
  | 'connected'
  | 'rejected'
  | 'busy'
  | 'missed'
  | 'ended'
  | 'cancelled'
  | 'failed';

export type CallDirection = 'incoming' | 'outgoing';

export interface UserProfile {
  uid: string;
  phoneNumber: string;
  displayName: string;
  photoURL: string | null;
  about?: string;
  isOnline: boolean;
  lastSeen: number; // epoch ms
  activeCallId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Contact {
  uid: string;
  displayName: string;
  phoneNumber: string;
  photoURL: string | null;
  addedAt: number;
  isOnline?: boolean;
  lastSeen?: number;
}

export interface SessionDescriptionPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallSession {
  callId: string;
  callerId: string;
  callerName: string;
  callerPhone: string;
  callerPhotoURL: string | null;
  calleeId: string;
  calleeName: string;
  calleePhone: string;
  calleePhotoURL: string | null;
  type: CallType;
  status: CallStatus;
  offer: SessionDescriptionPayload | null;
  answer: SessionDescriptionPayload | null;
  createdAt: number;
  updatedAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  endedBy: string | null;
}

export interface CallHistoryItem {
  callId: string;
  peerUid: string;
  peerName: string;
  peerPhone: string;
  peerPhotoURL: string | null;
  type: CallType;
  direction: CallDirection;
  status: 'completed' | 'rejected' | 'busy' | 'missed' | 'ended' | 'cancelled' | 'failed';
  startedAt: number;
  endedAt: number | null;
  durationSeconds: number;
}

export interface IncomingCallPayload {
  callId: string;
  callerId: string;
  callerName: string;
  callerPhone: string;
  callerPhotoURL: string | null;
  callType: CallType;
  timestamp: number;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export type ChatAttachment =
  | {
      kind: 'image' | 'file';
      name: string;
      size: number;
      mime: string;
      width?: number;
      height?: number;
    }
  | { kind: 'contact'; name: string; phone: string }
  | { kind: 'location'; latitude: number; longitude: number };

export interface ChatMessage {
  id: string;
  chatKey: string;
  fromUid: string;
  fromName?: string;
  fromPhone?: string;
  toUid: string;
  text: string;
  attachment?: ChatAttachment;
  createdAt: number;
  readAt: number | null;
}

export interface ChatThread {
  chatKey: string;
  peer: UserProfile;
  lastMessage: ChatMessage;
  unreadCount: number;
}

export interface AppSettings {
  ringtoneEnabled: boolean;
  vibrationEnabled: boolean;
  speakerByDefaultVideo: boolean;
  showOnlineStatus: boolean;
  nativeCallUiEnabled: boolean;
}
