import { getApp } from '@react-native-firebase/app';
import {
  getAuth,
  signOut,
} from '@react-native-firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Timestamp,
} from '@react-native-firebase/firestore';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import {
  getMessaging,
  getToken,
  registerDeviceForRemoteMessages,
} from '@react-native-firebase/messaging';
import {
  getDownloadURL,
  getStorage,
  putFile,
  ref as storageRef,
} from '@react-native-firebase/storage';
import { ENV } from '../config/env';
import type {
  CallHistoryItem,
  CallStatus,
  CallType,
  Contact,
  IceServerConfig,
  UserProfile,
} from '../types/models';
import { normalizePhoneNumber } from '../utils/phone';

const USERS_COLLECTION = 'users';
const CALLS_COLLECTION = 'calls';

function toEpochMs(value: unknown): number {
  if (typeof value === 'number') {
    return value;
  }
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as Timestamp).toMillis === 'function'
  ) {
    return (value as Timestamp).toMillis();
  }
  return Date.now();
}

function mapUserDoc(docSnap: DocumentSnapshot<DocumentData>): UserProfile | null {
  if (!docSnap.exists()) {
    return null;
  }
  const data = docSnap.data();
  if (!data) {
    return null;
  }
  return {
    uid: docSnap.id,
    phoneNumber: String(data.phoneNumber ?? ''),
    displayName: String(data.displayName ?? 'ConnectCall User'),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
    about: typeof data.about === 'string' ? data.about : 'Available on ConnectCall',
    isOnline: Boolean(data.isOnline),
    lastSeen: toEpochMs(data.lastSeen),
    activeCallId: typeof data.activeCallId === 'string' ? data.activeCallId : null,
    createdAt: toEpochMs(data.createdAt),
    updatedAt: toEpochMs(data.updatedAt),
  };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = getFirestore();
  const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
  return mapUserDoc(snap);
}

export function subscribeUserProfile(
  uid: string,
  onChange: (profile: UserProfile | null) => void,
): () => void {
  const db = getFirestore();
  return onSnapshot(
    doc(db, USERS_COLLECTION, uid),
    snap => onChange(mapUserDoc(snap)),
    err => {
      console.warn('[firebaseService] subscribeUserProfile error:', err);
    },
  );
}

export async function uploadProfileAvatar(uid: string, localFileUri: string): Promise<string> {
  const avatarRef = storageRef(getStorage(), `avatars/${uid}/profile.jpg`);
  await putFile(avatarRef, localFileUri);
  return getDownloadURL(avatarRef);
}

export async function upsertUserProfile(params: {
  uid: string;
  phoneNumber: string;
  displayName: string;
  photoURL: string | null;
  about?: string;
}): Promise<UserProfile> {
  const now = Date.now();
  const db = getFirestore();
  const userRef = doc(db, USERS_COLLECTION, params.uid);
  const existing = await getDoc(userRef);

  const payload: UserProfile = {
    uid: params.uid,
    phoneNumber: normalizePhoneNumber(params.phoneNumber),
    displayName: params.displayName.trim(),
    photoURL: params.photoURL,
    about: params.about?.trim() || 'Available on ConnectCall',
    isOnline: true,
    lastSeen: now,
    activeCallId: existing.exists()
      ? (existing.data()?.activeCallId as string | null) ?? null
      : null,
    createdAt: existing.exists() ? toEpochMs(existing.data()?.createdAt) : now,
    updatedAt: now,
  };

  await setDoc(userRef, payload, { merge: true });
  return payload;
}

export async function updatePresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    const db = getFirestore();
    await updateDoc(doc(db, USERS_COLLECTION, uid), {
      isOnline,
      lastSeen: Date.now(),
      updatedAt: Date.now(),
    });
  } catch {
    // Profile might not be created yet during initial signup
  }
}

export async function registerFcmToken(uid: string): Promise<string | null> {
  try {
    const messaging = getMessaging();
    await registerDeviceForRemoteMessages(messaging);
    const token = await getToken(messaging);
    if (!token) {
      return null;
    }

    const db = getFirestore();
    await setDoc(
      doc(db, USERS_COLLECTION, uid, 'private', 'messaging'),
      {
        fcmTokens: arrayUnion(token),
        updatedAt: Date.now(),
      },
      { merge: true },
    );

    return token;
  } catch (err) {
    console.warn('[firebaseService] registerFcmToken failed:', err);
    return null;
  }
}

export async function removeFcmToken(uid: string): Promise<void> {
  try {
    const token = await getToken(getMessaging());
    if (!token) {
      return;
    }
    const db = getFirestore();
    await setDoc(
      doc(db, USERS_COLLECTION, uid, 'private', 'messaging'),
      {
        fcmTokens: arrayRemove(token),
        updatedAt: Date.now(),
      },
      { merge: true },
    );
  } catch (err) {
    console.warn('[firebaseService] removeFcmToken failed:', err);
  }
}

export async function searchUsersByPhone(
  rawPhoneQuery: string,
  currentUid: string,
): Promise<UserProfile[]> {
  const cleaned = rawPhoneQuery.trim();
  if (!cleaned) {
    return [];
  }

  const db = getFirestore();
  const usersCol = collection(db, USERS_COLLECTION);
  const normalized = normalizePhoneNumber(cleaned);
  const resultsMap = new Map<string, UserProfile>();

  const exactQ = query(usersCol, where('phoneNumber', '==', normalized), limit(10));
  const exactSnap = await getDocs(exactQ);

  exactSnap.forEach(docSnap => {
    const user = mapUserDoc(docSnap);
    if (user && user.uid !== currentUid) {
      resultsMap.set(user.uid, user);
    }
  });

  if (cleaned.startsWith('+') && cleaned.length >= 4) {
    const prefixQ = query(
      usersCol,
      where('phoneNumber', '>=', normalized),
      where('phoneNumber', '<=', `${normalized}\uf8ff`),
      limit(15),
    );
    const prefixSnap = await getDocs(prefixQ);

    prefixSnap.forEach(docSnap => {
      const user = mapUserDoc(docSnap);
      if (user && user.uid !== currentUid) {
        resultsMap.set(user.uid, user);
      }
    });
  }

  return Array.from(resultsMap.values());
}

export function subscribeContacts(
  uid: string,
  onChange: (contacts: Contact[]) => void,
): () => void {
  const db = getFirestore();
  const contactsQ = query(
    collection(db, USERS_COLLECTION, uid, 'contacts'),
    orderBy('displayName', 'asc'),
  );

  return onSnapshot(
    contactsQ,
    async snap => {
      const baseContacts: Contact[] = snap.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          uid: docSnap.id,
          displayName: String(data.displayName ?? 'Unknown'),
          phoneNumber: String(data.phoneNumber ?? ''),
          photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
          addedAt: toEpochMs(data.addedAt),
        };
      });

      const enriched = await Promise.all(
        baseContacts.map(async contact => {
          try {
            const userDoc = await getDoc(doc(db, USERS_COLLECTION, contact.uid));
            const profile = mapUserDoc(userDoc);
            if (profile) {
              return {
                ...contact,
                displayName: profile.displayName,
                photoURL: profile.photoURL,
                isOnline: profile.isOnline,
                lastSeen: profile.lastSeen,
              };
            }
          } catch {
            // Keep base contact info
          }
          return contact;
        }),
      );

      onChange(enriched);
    },
    err => {
      console.warn('[firebaseService] subscribeContacts error:', err);
    },
  );
}

export async function addUserToContacts(
  currentUid: string,
  targetUser: UserProfile,
): Promise<void> {
  const db = getFirestore();
  await setDoc(doc(db, USERS_COLLECTION, currentUid, 'contacts', targetUser.uid), {
    uid: targetUser.uid,
    displayName: targetUser.displayName,
    phoneNumber: targetUser.phoneNumber,
    photoURL: targetUser.photoURL,
    addedAt: Date.now(),
  });
}

export async function removeUserFromContacts(
  currentUid: string,
  contactUid: string,
): Promise<void> {
  const db = getFirestore();
  await deleteDoc(doc(db, USERS_COLLECTION, currentUid, 'contacts', contactUid));
}

export async function checkIsContact(currentUid: string, targetUid: string): Promise<boolean> {
  const db = getFirestore();
  const snap = await getDoc(doc(db, USERS_COLLECTION, currentUid, 'contacts', targetUid));
  return snap.exists();
}

export function subscribeCallHistory(
  uid: string,
  onChange: (items: CallHistoryItem[]) => void,
): () => void {
  const db = getFirestore();
  const historyQ = query(
    collection(db, USERS_COLLECTION, uid, 'callHistory'),
    orderBy('startedAt', 'desc'),
    limit(50),
  );

  return onSnapshot(
    historyQ,
    snap => {
      const items: CallHistoryItem[] = snap.docs.map(docSnap => {
        const d = docSnap.data();
        return {
          callId: String(d.callId ?? docSnap.id),
          peerUid: String(d.peerUid ?? ''),
          peerName: String(d.peerName ?? 'Unknown'),
          peerPhone: String(d.peerPhone ?? ''),
          peerPhotoURL: typeof d.peerPhotoURL === 'string' ? d.peerPhotoURL : null,
          type: d.type === 'video' ? 'video' : 'audio',
          direction: d.direction === 'incoming' ? 'incoming' : 'outgoing',
          status: (d.status ?? 'missed') as CallHistoryItem['status'],
          startedAt: toEpochMs(d.startedAt),
          endedAt: d.endedAt ? toEpochMs(d.endedAt) : null,
          durationSeconds: Number(d.durationSeconds ?? 0),
        };
      });
      onChange(items);
    },
    err => {
      console.warn('[firebaseService] subscribeCallHistory error:', err);
    },
  );
}

export async function deleteCallHistoryItem(uid: string, callId: string): Promise<void> {
  const db = getFirestore();
  await deleteDoc(doc(db, USERS_COLLECTION, uid, 'callHistory', callId));
}

function getFunctionsInstance() {
  return getFunctions(getApp(), ENV.firebaseFunctionsRegion);
}

export interface InitiateCallResponse {
  callId: string;
  status: CallStatus;
  callee: {
    uid: string;
    displayName: string;
    phoneNumber: string;
    photoURL: string | null;
  };
}

export async function initiateCallOnServer(params: {
  calleeUid?: string;
  calleePhone?: string;
  callType: CallType;
}): Promise<InitiateCallResponse> {
  const callable = httpsCallable<typeof params, InitiateCallResponse>(
    getFunctionsInstance(),
    'initiateCall',
  );
  const response = await callable(params);
  return response.data;
}

export async function updateCallStatusOnServer(params: {
  callId: string;
  status: CallStatus;
}): Promise<void> {
  const callable = httpsCallable<typeof params, { ok: boolean }>(
    getFunctionsInstance(),
    'updateCallStatus',
  );
  await callable(params);
}

export async function fetchIceServers(): Promise<IceServerConfig[]> {
  const fallback: IceServerConfig[] = [{ urls: ENV.fallbackStunUrls }];
  if (ENV.turnServerUrl && ENV.turnUsername && ENV.turnCredential) {
    fallback.push({
      urls: ENV.turnServerUrl,
      username: ENV.turnUsername,
      credential: ENV.turnCredential,
    });
  }

  try {
    const callable = httpsCallable<Record<string, never>, { iceServers?: IceServerConfig[] }>(
      getFunctionsInstance(),
      'getIceServers',
    );
    const result = await callable({});
    const data = result.data;
    if (data?.iceServers && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
      return data.iceServers;
    }
  } catch (err) {
    console.warn('[firebaseService] fetchIceServers falling back to local config:', err);
  }
  return fallback;
}

export function getCallDocRef(callId: string): DocumentReference<DocumentData, DocumentData> {
  return doc(getFirestore(), CALLS_COLLECTION, callId);
}

export async function signOutUser(uid: string | undefined): Promise<void> {
  if (uid) {
    await updatePresence(uid, false);
    await removeFcmToken(uid);
  }
  await signOut(getAuth());
}
