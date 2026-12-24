import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  CallHistoryItem,
  CallStatus,
  CallType,
  ChatAttachment,
  ChatMessage,
  ChatThread,
  Contact,
  IceServerConfig,
  UserProfile,
} from '../types/models';
import { ENV } from '../config/env';
import { formatPhoneForDisplay, normalizePhoneNumber } from '../utils/phone';
import { cloudRelay } from './cloudRelayService';

const SERVER_URL_KEY = 'connectcall_server_url_v2';
const USER_SESSION_KEY = 'connectcall_user_session_v1';
const DIRECTORY_KEY = 'connectcall_directory_v2';
const CONTACTS_KEY_PREFIX = 'connectcall_contacts_v2_';
const CALLS_KEY_PREFIX = 'connectcall_calls_v2_';
const CHATS_KEY_PREFIX = 'connectcall_chats_v2_';

export const DEFAULT_SERVER_URL = 'cloud://global';

let cachedServerUrl = DEFAULT_SERVER_URL;

export type RealtimeEventHandler = (event: string, data: any) => void;

interface StoredChatEntry {
  peer: UserProfile;
  messages: ChatMessage[];
}

const activeCallPeerMap = new Map<
  string,
  { peerUid: string; peerName: string; peerPhone: string; startedAt: number }
>();

export function isCloudMode(url: string = cachedServerUrl): boolean {
  const clean = url.trim().toLowerCase();
  return !clean || clean.startsWith('cloud:');
}

function uidFromPhone(phoneNumber: string): string {
  const digits = phoneNumber.replace(/\D/g, '');
  return `cc_${digits || Math.random().toString(36).slice(2, 10)}`;
}

function parsePhoneFromUid(uid: string): string | null {
  if (uid.startsWith('cc_')) {
    const digits = uid.slice(3);
    if (/^\d{7,15}$/.test(digits)) {
      return `+${digits}`;
    }
  }
  return null;
}

async function loadDirectoryMap(): Promise<Record<string, UserProfile>> {
  try {
    const raw = await AsyncStorage.getItem(DIRECTORY_KEY);
    return raw ? (JSON.parse(raw) as Record<string, UserProfile>) : {};
  } catch {
    return {};
  }
}

async function upsertDirectoryUser(user: UserProfile): Promise<void> {
  const dir = await loadDirectoryMap();
  const prev = dir[user.uid];
  dir[user.uid] = {
    ...(prev || {}),
    ...user,
    displayName: user.displayName || prev?.displayName || formatPhoneForDisplay(user.phoneNumber),
  };
  await AsyncStorage.setItem(DIRECTORY_KEY, JSON.stringify(dir)).catch(() => {});
}

async function loadContactsLocal(uid: string): Promise<Contact[]> {
  try {
    const raw = await AsyncStorage.getItem(`${CONTACTS_KEY_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as Contact[]) : [];
  } catch {
    return [];
  }
}

async function saveContactsLocal(uid: string, list: Contact[]): Promise<void> {
  await AsyncStorage.setItem(`${CONTACTS_KEY_PREFIX}${uid}`, JSON.stringify(list)).catch(() => {});
}

async function loadHistoryLocal(uid: string): Promise<CallHistoryItem[]> {
  try {
    const raw = await AsyncStorage.getItem(`${CALLS_KEY_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as CallHistoryItem[]) : [];
  } catch {
    return [];
  }
}

async function saveHistoryLocal(uid: string, list: CallHistoryItem[]): Promise<void> {
  await AsyncStorage.setItem(
    `${CALLS_KEY_PREFIX}${uid}`,
    JSON.stringify(list.slice(0, 100)),
  ).catch(() => {});
}

async function loadChatsLocal(uid: string): Promise<Record<string, StoredChatEntry>> {
  try {
    const raw = await AsyncStorage.getItem(`${CHATS_KEY_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as Record<string, StoredChatEntry>) : {};
  } catch {
    return {};
  }
}

async function saveChatsLocal(
  uid: string,
  map: Record<string, StoredChatEntry>,
): Promise<void> {
  await AsyncStorage.setItem(`${CHATS_KEY_PREFIX}${uid}`, JSON.stringify(map)).catch(() => {});
}

function buildSyntheticUser(uidOrPhone: string): UserProfile | null {
  const fromUid = parsePhoneFromUid(uidOrPhone);
  const phone = fromUid ?? (uidOrPhone.trim().startsWith('+') ? uidOrPhone.trim() : null);
  if (!phone) {
    return null;
  }
  const normalized = normalizePhoneNumber(phone);
  const uid = uidOrPhone.startsWith('cc_') ? uidOrPhone : uidFromPhone(normalized);
  const now = Date.now();
  return {
    uid,
    phoneNumber: normalized,
    displayName: formatPhoneForDisplay(normalized),
    photoURL: null,
    about: 'Available on ConnectCall',
    isOnline: false,
    lastSeen: 0,
    activeCallId: null,
    createdAt: now,
    updatedAt: now,
  };
}

class RealtimeHub {
  private ws: any = null;
  private uid: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<RealtimeEventHandler>();
  private intentionallyClosed = false;
  private unsubCloud: (() => void) | null = null;
  private callEventBuffer = new Map<string, Array<{ event: string; data: any; ts: number }>>();

  public subscribe(handler: RealtimeEventHandler): () => void {
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  public consumeBufferedCallEvents(
    callId: string,
  ): Array<{ event: string; data: any }> {
    const items = this.callEventBuffer.get(callId) || [];
    this.callEventBuffer.delete(callId);
    const cutoff = Date.now() - 30_000;
    return items
      .filter(i => i.ts >= cutoff)
      .map(i => ({ event: i.event, data: i.data }));
  }

  public emit(event: string, data: any): void {
    if ((event === 'call_status' || event === 'webrtc_signal') && data?.callId) {
      const id = String(data.callId);
      const list = this.callEventBuffer.get(id) || [];
      list.push({ event, data, ts: Date.now() });
      if (list.length > 40) {
        list.shift();
      }
      this.callEventBuffer.set(id, list);
    }
    this.listeners.forEach(fn => {
      try {
        fn(event, data);
      } catch {
        // Ignore listener error
      }
    });
  }

  public connect(uid: string, profile?: UserProfile | null): void {
    if (isCloudMode()) {
      this.closeLanSocket();
      this.uid = uid;
      this.intentionallyClosed = false;
      if (!this.unsubCloud) {
        this.unsubCloud = cloudRelay.subscribe((topic, payload) => {
          this.handleCloudTopic(topic, payload).catch(() => {});
        });
      }
      cloudRelay.connect(uid, profile);
      return;
    }

    cloudRelay.disconnect(false);
    this.unsubCloud?.();
    this.unsubCloud = null;

    if (this.uid === uid && this.ws && this.ws.readyState <= 1) {
      return;
    }
    this.disconnect();
    this.uid = uid;
    this.intentionallyClosed = false;
    this.openLanSocket();
  }

  public disconnect(): void {
    this.intentionallyClosed = true;
    this.uid = null;
    cloudRelay.disconnect(true);
    this.unsubCloud?.();
    this.unsubCloud = null;
    this.closeLanSocket();
  }

  public reconnectIfConnected(profile?: UserProfile | null): void {
    if (this.uid) {
      const targetUid = this.uid;
      this.disconnect();
      this.connect(targetUid, profile);
    }
  }

  private async handleCloudTopic(topic: string, payload: any): Promise<void> {
    if (!payload) {
      return;
    }
    if (topic.startsWith('connectcall_app_v2/presence/')) {
      const user = payload as UserProfile;
      if (user?.uid && user.phoneNumber) {
        const freshOnline =
          Boolean(user.isOnline) && Date.now() - Number(user.lastSeen || 0) < 120_000;
        await upsertDirectoryUser({ ...user, isOnline: freshOnline });
        this.emit('presence', { ...user, isOnline: freshOnline });
      }
      return;
    }

    if (topic.startsWith('connectcall_app_v2/inbox/') && payload.event) {
      const event = String(payload.event);
      const data = payload.data;
      const myUid = this.uid;

      if (event === 'incoming_call' && data?.callId && myUid) {
        const callerId = String(data.callerId || '');
        const callerName = String(data.callerName || 'Unknown Caller');
        const callerPhone = String(data.callerPhone || '');
        activeCallPeerMap.set(String(data.callId), {
          peerUid: callerId,
          peerName: callerName,
          peerPhone: callerPhone,
          startedAt: Number(data.timestamp || Date.now()),
        });
        if (callerId && callerPhone) {
          const existing = buildSyntheticUser(callerId);
          await upsertDirectoryUser({
            ...(existing || {
              uid: callerId,
              phoneNumber: callerPhone,
              displayName: callerName,
              photoURL: null,
              isOnline: true,
              lastSeen: Date.now(),
              activeCallId: null,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            }),
            uid: callerId,
            phoneNumber: callerPhone,
            displayName: callerName,
            photoURL: data.callerPhotoURL ?? null,
            isOnline: true,
            lastSeen: Date.now(),
          });
        }
        const history = await loadHistoryLocal(myUid);
        const item: CallHistoryItem = {
          callId: String(data.callId),
          peerUid: callerId,
          peerName: callerName,
          peerPhone: callerPhone,
          peerPhotoURL: data.callerPhotoURL ?? null,
          type: data.callType === 'video' ? 'video' : 'audio',
          direction: 'incoming',
          status: 'missed',
          startedAt: Number(data.timestamp || Date.now()),
          endedAt: null,
          durationSeconds: 0,
        };
        await saveHistoryLocal(myUid, [
          item,
          ...history.filter(h => h.callId !== item.callId),
        ]);
      } else if (event === 'call_status' && data?.callId && myUid) {
        const callId = String(data.callId);
        const st = String(data.status || '') as CallStatus;
        await finalizeCallHistory(myUid, callId, st);
      } else if (event === 'chat_message' && data?.id && myUid) {
        const msg = data as ChatMessage;
        const peerUid = msg.fromUid === myUid ? msg.toUid : msg.fromUid;
        const dir = await loadDirectoryMap();
        const peer =
          dir[peerUid] ||
          ({
            uid: peerUid,
            phoneNumber: msg.fromPhone || parsePhoneFromUid(peerUid) || '',
            displayName: msg.fromName || formatPhoneForDisplay(msg.fromPhone || peerUid),
            photoURL: null,
            isOnline: true,
            lastSeen: Date.now(),
            activeCallId: null,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          } as UserProfile);
        await upsertDirectoryUser(peer);
        const chats = await loadChatsLocal(myUid);
        const entry = chats[peerUid] || { peer, messages: [] };
        if (!entry.messages.some(m => m.id === msg.id)) {
          entry.messages = [...entry.messages, msg];
        }
        entry.peer = { ...peer, isOnline: true, lastSeen: Date.now() };
        chats[peerUid] = entry;
        await saveChatsLocal(myUid, chats);
      } else if (event === 'messages_read' && data?.readerUid && myUid) {
        const readerUid = String(data.readerUid);
        const chats = await loadChatsLocal(myUid);
        const entry = chats[readerUid];
        if (entry) {
          const now = Date.now();
          entry.messages = entry.messages.map(m =>
            m.fromUid === myUid && !m.readAt ? { ...m, readAt: now } : m,
          );
          chats[readerUid] = entry;
          await saveChatsLocal(myUid, chats);
        }
      }

      this.emit(event, data);
    }
  }

  private closeLanSocket(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  private openLanSocket(): void {
    if (!this.uid || this.intentionallyClosed || isCloudMode()) {
      return;
    }
    const base = cachedServerUrl.replace(/\/+$/, '');
    const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    const url = `${wsBase}/ws?uid=${encodeURIComponent(this.uid)}`;

    try {
      const WsCtor = (globalThis as any).WebSocket;
      const sock = new WsCtor(url);
      this.ws = sock;

      sock.onmessage = (evt: { data?: unknown }) => {
        try {
          const parsed = JSON.parse(String(evt.data || '{}'));
          if (parsed && parsed.event) {
            this.emit(parsed.event, parsed.data);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      sock.onclose = () => {
        if (this.ws === sock) {
          this.ws = null;
        }
        if (!this.intentionallyClosed && this.uid && !isCloudMode()) {
          if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
          }
          this.reconnectTimer = setTimeout(() => {
            this.openLanSocket();
          }, 2500);
        }
      };

      sock.onerror = () => {
        // onclose handles reconnect
      };
    } catch {
      // Retry via timer
    }
  }
}

export const realtimeHub = new RealtimeHub();

async function finalizeCallHistory(
  myUid: string,
  callId: string,
  status: CallStatus,
): Promise<void> {
  const mapped: CallHistoryItem['status'] =
    status === 'connected'
      ? 'completed'
      : status === 'rejected' ||
          status === 'busy' ||
          status === 'missed' ||
          status === 'cancelled' ||
          status === 'failed'
        ? status
        : status === 'ended'
          ? 'completed'
          : 'ended';
  const history = await loadHistoryLocal(myUid);
  const idx = history.findIndex(h => h.callId === callId);
  if (idx >= 0) {
    const prev = history[idx];
    const endedAt = Date.now();
    const duration =
      mapped === 'completed'
        ? Math.max(prev.durationSeconds || 1, Math.round((endedAt - prev.startedAt) / 1000))
        : prev.durationSeconds;
    history[idx] = {
      ...prev,
      status: prev.status === 'completed' && mapped === 'ended' ? 'completed' : mapped,
      endedAt,
      durationSeconds: duration,
    };
    await saveHistoryLocal(myUid, history);
  }
}

export async function getServerUrl(): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(SERVER_URL_KEY);
    if (raw && raw.trim()) {
      cachedServerUrl = raw.trim().replace(/\/+$/, '');
    }
  } catch {
    // Keep default
  }
  return cachedServerUrl;
}

export function getCachedServerUrl(): string {
  return cachedServerUrl;
}

export async function setServerUrl(nextUrl: string): Promise<string> {
  const clean = nextUrl.trim().replace(/\/+$/, '') || DEFAULT_SERVER_URL;
  cachedServerUrl = clean;
  await AsyncStorage.setItem(SERVER_URL_KEY, clean).catch(() => {});
  const saved = await loadSavedUserSession();
  realtimeHub.reconnectIfConnected(saved);
  return clean;
}

export async function loadSavedUserSession(): Promise<UserProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_SESSION_KEY);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export async function saveUserSession(user: UserProfile | null): Promise<void> {
  if (!user) {
    await AsyncStorage.removeItem(USER_SESSION_KEY).catch(() => {});
    return;
  }
  await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(user)).catch(() => {});
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const base = cachedServerUrl || (await getServerUrl());
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
  try {
    const res = await fetch(`${base}${path}`, {
      ...options,
      ...(controller ? { signal: controller.signal as any } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      const err = new Error(data?.error || `Server error (${res.status})`);
      (err as any).code = data?.code;
      throw err;
    }
    return data as T;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function loginWithPhoneServer(params: {
  phoneNumber: string;
  displayName?: string;
}): Promise<{ user: UserProfile; isNew: boolean }> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ user: UserProfile; isNew: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    await saveUserSession(res.user);
    return res;
  }

  const normalized = normalizePhoneNumber(params.phoneNumber);
  const existing = await loadSavedUserSession();
  const uid = uidFromPhone(normalized);
  const now = Date.now();
  const isNew = !existing || existing.uid !== uid;
  const nameClean =
    params.displayName?.trim() ||
    (existing?.uid === uid ? existing.displayName : '') ||
    formatPhoneForDisplay(normalized);

  const user: UserProfile = {
    uid,
    phoneNumber: normalized,
    displayName: nameClean,
    photoURL: existing?.uid === uid ? existing.photoURL : null,
    about: existing?.uid === uid ? existing.about : 'Hey there! I am using ConnectCall.',
    isOnline: true,
    lastSeen: now,
    activeCallId: null,
    createdAt: existing?.uid === uid ? existing.createdAt : now,
    updatedAt: now,
  };

  await saveUserSession(user);
  await upsertDirectoryUser(user);
  cloudRelay.connect(uid, user);
  return { user, isNew };
}

export async function updateProfileServer(params: {
  uid: string;
  displayName: string;
  about?: string;
}): Promise<UserProfile> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ user: UserProfile }>('/api/users/profile', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    await saveUserSession(res.user);
    return res.user;
  }

  const current = (await loadSavedUserSession()) || buildSyntheticUser(params.uid);
  if (!current) {
    throw new Error('User session missing');
  }
  const updated: UserProfile = {
    ...current,
    displayName: params.displayName.trim() || current.displayName,
    about: params.about !== undefined ? params.about.trim() : current.about,
    updatedAt: Date.now(),
    lastSeen: Date.now(),
    isOnline: true,
  };
  await saveUserSession(updated);
  await upsertDirectoryUser(updated);
  cloudRelay.publishPresence(updated, true);
  return updated;
}

export async function fetchUserProfileServer(uid: string): Promise<UserProfile | null> {
  if (!isCloudMode()) {
    try {
      const res = await apiRequest<{ user: UserProfile }>(`/api/users/${encodeURIComponent(uid)}`);
      return res.user;
    } catch {
      return null;
    }
  }

  const session = await loadSavedUserSession();
  if (session && session.uid === uid) {
    return session;
  }
  const dir = await loadDirectoryMap();
  if (dir[uid]) {
    return {
      ...dir[uid],
      isOnline:
        Boolean(dir[uid].isOnline) && Date.now() - Number(dir[uid].lastSeen || 0) < 120_000,
    };
  }
  return buildSyntheticUser(uid);
}

export async function searchUsersServer(
  queryText: string,
  excludeUid: string,
): Promise<UserProfile[]> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ users: UserProfile[] }>(
      `/api/users/search?q=${encodeURIComponent(queryText)}&excludeUid=${encodeURIComponent(excludeUid)}`,
    );
    return res.users || [];
  }

  const q = queryText.trim().toLowerCase();
  const qDigits = queryText.replace(/\D/g, '');
  const dir = await loadDirectoryMap();
  const matches = Object.values(dir).filter(u => {
    if (u.uid === excludeUid) {
      return false;
    }
    const nameMatch = u.displayName.toLowerCase().includes(q);
    const phoneDigits = u.phoneNumber.replace(/\D/g, '');
    const phoneMatch =
      u.phoneNumber.toLowerCase().includes(q) || (qDigits.length >= 3 && phoneDigits.includes(qDigits));
    return nameMatch || phoneMatch;
  });

  if (qDigits.length >= 7 && qDigits.length <= 15) {
    const normalized = normalizePhoneNumber(
      queryText.trim().startsWith('+') ? queryText.trim() : qDigits,
    );
    const syntheticUid = uidFromPhone(normalized);
    if (syntheticUid !== excludeUid && !matches.some(m => m.uid === syntheticUid)) {
      const synth = buildSyntheticUser(normalized);
      if (synth) {
        matches.unshift(synth);
      }
    }
  }

  return matches.sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
}

export async function fetchOnlineUsersServer(excludeUid: string): Promise<UserProfile[]> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ users: UserProfile[] }>(
      `/api/users/online?excludeUid=${encodeURIComponent(excludeUid)}`,
    );
    return res.users || [];
  }

  const dir = await loadDirectoryMap();
  const now = Date.now();
  return Object.values(dir)
    .filter(u => u.uid !== excludeUid)
    .map(u => ({
      ...u,
      isOnline: Boolean(u.isOnline) && now - Number(u.lastSeen || 0) < 120_000,
    }))
    .sort((a, b) => {
      if (a.isOnline !== b.isOnline) {
        return Number(b.isOnline) - Number(a.isOnline);
      }
      return (b.lastSeen || 0) - (a.lastSeen || 0);
    });
}

export async function fetchContactsServer(uid: string): Promise<Contact[]> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ contacts: Contact[] }>(
      `/api/contacts?uid=${encodeURIComponent(uid)}`,
    );
    return res.contacts || [];
  }

  const [contacts, dir] = await Promise.all([loadContactsLocal(uid), loadDirectoryMap()]);
  const now = Date.now();
  return contacts.map(c => {
    const live = dir[c.uid];
    if (!live) {
      return c;
    }
    return {
      ...c,
      displayName: live.displayName || c.displayName,
      photoURL: live.photoURL ?? c.photoURL,
      isOnline: Boolean(live.isOnline) && now - Number(live.lastSeen || 0) < 120_000,
      lastSeen: live.lastSeen || c.lastSeen,
    };
  });
}

export async function addContactServer(uid: string, targetUid: string): Promise<void> {
  if (!isCloudMode()) {
    await apiRequest('/api/contacts', {
      method: 'POST',
      body: JSON.stringify({ uid, targetUid }),
    });
    return;
  }

  const [contacts, peer] = await Promise.all([
    loadContactsLocal(uid),
    fetchUserProfileServer(targetUid),
  ]);
  if (!peer || contacts.some(c => c.uid === targetUid)) {
    return;
  }
  await upsertDirectoryUser(peer);
  const next: Contact = {
    uid: peer.uid,
    displayName: peer.displayName,
    phoneNumber: peer.phoneNumber,
    photoURL: peer.photoURL,
    addedAt: Date.now(),
    isOnline: peer.isOnline,
    lastSeen: peer.lastSeen,
  };
  await saveContactsLocal(uid, [next, ...contacts]);
}

export async function removeContactServer(uid: string, contactUid: string): Promise<void> {
  if (!isCloudMode()) {
    await apiRequest('/api/contacts', {
      method: 'DELETE',
      body: JSON.stringify({ uid, contactUid }),
    });
    return;
  }

  const contacts = await loadContactsLocal(uid);
  await saveContactsLocal(
    uid,
    contacts.filter(c => c.uid !== contactUid),
  );
}

export async function fetchCallHistoryServer(uid: string): Promise<CallHistoryItem[]> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ history: CallHistoryItem[] }>(
      `/api/calls/history?uid=${encodeURIComponent(uid)}`,
    );
    return res.history || [];
  }

  return loadHistoryLocal(uid);
}

export async function deleteCallHistoryServer(uid: string, callId: string): Promise<void> {
  if (!isCloudMode()) {
    await apiRequest(
      `/api/calls/history/${encodeURIComponent(callId)}?uid=${encodeURIComponent(uid)}`,
      { method: 'DELETE' },
    );
    return;
  }

  const history = await loadHistoryLocal(uid);
  await saveHistoryLocal(
    uid,
    history.filter(h => h.callId !== callId),
  );
}

export async function initiateCallServer(params: {
  callerUid: string;
  calleeUid?: string;
  calleePhone?: string;
  callType: CallType;
}): Promise<{
  callId: string;
  status: CallStatus;
  callee: UserProfile;
}> {
  if (!isCloudMode()) {
    return apiRequest('/api/calls/initiate', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  const caller =
    (await loadSavedUserSession()) ||
    buildSyntheticUser(params.callerUid) || {
      uid: params.callerUid,
      phoneNumber: '',
      displayName: 'ConnectCall User',
      photoURL: null,
      isOnline: true,
      lastSeen: Date.now(),
      activeCallId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

  const targetUid =
    params.calleeUid ||
    (params.calleePhone ? uidFromPhone(normalizePhoneNumber(params.calleePhone)) : '');
  if (!targetUid) {
    throw new Error('Callee phone or ID is required');
  }

  const callee =
    (await fetchUserProfileServer(targetUid)) ||
    buildSyntheticUser(params.calleePhone || targetUid);
  if (!callee) {
    throw new Error('Unable to resolve recipient mobile number');
  }
  await upsertDirectoryUser(callee);

  const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = Date.now();
  activeCallPeerMap.set(callId, {
    peerUid: callee.uid,
    peerName: callee.displayName,
    peerPhone: callee.phoneNumber,
    startedAt: now,
  });

  const history = await loadHistoryLocal(params.callerUid);
  const newItem: CallHistoryItem = {
    callId,
    peerUid: callee.uid,
    peerName: callee.displayName,
    peerPhone: callee.phoneNumber,
    peerPhotoURL: callee.photoURL,
    type: params.callType,
    direction: 'outgoing',
    status: 'missed',
    startedAt: now,
    endedAt: null,
    durationSeconds: 0,
  };
  await saveHistoryLocal(params.callerUid, [newItem, ...history]);

  cloudRelay.publishInbox(callee.uid, 'incoming_call', {
    callId,
    callerId: caller.uid,
    callerName: caller.displayName,
    callerPhone: caller.phoneNumber,
    callerPhotoURL: caller.photoURL,
    callType: params.callType,
    timestamp: now,
  });

  return {
    callId,
    status: 'ringing',
    callee,
  };
}

export async function updateCallStatusServer(params: {
  callId: string;
  uid: string;
  status: CallStatus;
}): Promise<void> {
  if (!isCloudMode()) {
    await apiRequest('/api/calls/status', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return;
  }

  await finalizeCallHistory(params.uid, params.callId, params.status);
  let peerUid = activeCallPeerMap.get(params.callId)?.peerUid;
  if (!peerUid) {
    const hist = await loadHistoryLocal(params.uid);
    peerUid = hist.find(h => h.callId === params.callId)?.peerUid;
  }
  if (peerUid) {
    cloudRelay.publishInbox(peerUid, 'call_status', {
      callId: params.callId,
      uid: params.uid,
      status: params.status,
    });
  }
}

export async function sendCallSignalServer(params: {
  callId: string;
  fromUid: string;
  toUid: string;
  signalType: 'offer' | 'answer' | 'ice';
  payload: unknown;
}): Promise<void> {
  if (!isCloudMode()) {
    await apiRequest('/api/calls/signal', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return;
  }

  cloudRelay.publishInbox(params.toUid, 'webrtc_signal', {
    callId: params.callId,
    fromUid: params.fromUid,
    signalType: params.signalType,
    payload: params.payload,
  });
}

export async function fetchChatsServer(uid: string): Promise<ChatThread[]> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ chats: ChatThread[] }>(
      `/api/chats?uid=${encodeURIComponent(uid)}`,
    );
    return res.chats || [];
  }

  const [chatsMap, dir] = await Promise.all([loadChatsLocal(uid), loadDirectoryMap()]);
  const now = Date.now();
  const threads: ChatThread[] = [];

  Object.entries(chatsMap).forEach(([peerUid, entry]) => {
    if (!entry.messages.length) {
      return;
    }
    const lastMessage = entry.messages[entry.messages.length - 1];
    const unreadCount = entry.messages.filter(m => m.fromUid !== uid && !m.readAt).length;
    const livePeer = dir[peerUid] || entry.peer;
    threads.push({
      chatKey: [uid, peerUid].sort().join('__'),
      peer: {
        ...livePeer,
        isOnline: Boolean(livePeer.isOnline) && now - Number(livePeer.lastSeen || 0) < 120_000,
      },
      lastMessage,
      unreadCount,
    });
  });

  return threads.sort((a, b) => b.lastMessage.createdAt - a.lastMessage.createdAt);
}

export async function fetchChatMessagesServer(
  uid: string,
  peerUid: string,
): Promise<{ peer: UserProfile; messages: ChatMessage[] }> {
  if (!isCloudMode()) {
    return apiRequest(
      `/api/chats/messages?uid=${encodeURIComponent(uid)}&peerUid=${encodeURIComponent(peerUid)}`,
    );
  }

  const [chatsMap, peerFromServer] = await Promise.all([
    loadChatsLocal(uid),
    fetchUserProfileServer(peerUid),
  ]);
  const entry = chatsMap[peerUid];
  const peer =
    peerFromServer ||
    entry?.peer ||
    buildSyntheticUser(peerUid) || {
      uid: peerUid,
      phoneNumber: '',
      displayName: peerUid,
      photoURL: null,
      isOnline: false,
      lastSeen: 0,
      activeCallId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  return {
    peer,
    messages: entry?.messages || [],
  };
}

export async function sendChatMessageServer(params: {
  fromUid: string;
  toUid: string;
  text: string;
  /** Files are stored under the message id, so the id is chosen before sending. */
  id?: string;
  attachment?: ChatAttachment;
}): Promise<ChatMessage> {
  if (!isCloudMode()) {
    const res = await apiRequest<{ message: ChatMessage }>('/api/chats/send', {
      method: 'POST',
      body: JSON.stringify({ fromUid: params.fromUid, toUid: params.toUid, text: params.text }),
    });
    return res.message;
  }

  const me = await loadSavedUserSession();
  const now = Date.now();
  const msg: ChatMessage = {
    id: params.id ?? `msg_${now}_${Math.random().toString(36).slice(2, 8)}`,
    chatKey: [params.fromUid, params.toUid].sort().join('__'),
    fromUid: params.fromUid,
    fromName: me?.displayName || 'ConnectCall User',
    fromPhone: me?.phoneNumber || '',
    toUid: params.toUid,
    text: params.text,
    attachment: params.attachment,
    createdAt: now,
    readAt: null,
  };

  const [chatsMap, peer] = await Promise.all([
    loadChatsLocal(params.fromUid),
    fetchUserProfileServer(params.toUid),
  ]);
  const fallbackPeer =
    peer ||
    buildSyntheticUser(params.toUid) || {
      uid: params.toUid,
      phoneNumber: '',
      displayName: params.toUid,
      photoURL: null,
      isOnline: false,
      lastSeen: 0,
      activeCallId: null,
      createdAt: now,
      updatedAt: now,
    };
  const entry = chatsMap[params.toUid] || { peer: fallbackPeer, messages: [] };
  entry.peer = fallbackPeer;
  entry.messages = [...entry.messages, msg];
  chatsMap[params.toUid] = entry;
  await saveChatsLocal(params.fromUid, chatsMap);

  cloudRelay.publishInbox(params.toUid, 'chat_message', msg);
  realtimeHub.emit('chat_message', msg);
  return msg;
}

export async function sendTypingServer(params: {
  fromUid: string;
  toUid: string;
  isTyping: boolean;
}): Promise<void> {
  if (!isCloudMode()) {
    await apiRequest('/api/chats/typing', {
      method: 'POST',
      body: JSON.stringify(params),
    }).catch(() => {});
    return;
  }

  cloudRelay.publishInbox(params.toUid, 'typing', params);
}

export async function markChatReadServer(uid: string, peerUid: string): Promise<void> {
  if (!isCloudMode()) {
    await apiRequest('/api/chats/read', {
      method: 'POST',
      body: JSON.stringify({ uid, peerUid }),
    }).catch(() => {});
    return;
  }

  const chatsMap = await loadChatsLocal(uid);
  const entry = chatsMap[peerUid];
  if (entry) {
    const now = Date.now();
    let changed = false;
    entry.messages = entry.messages.map(m => {
      if (m.fromUid === peerUid && !m.readAt) {
        changed = true;
        return { ...m, readAt: now };
      }
      return m;
    });
    if (changed) {
      chatsMap[peerUid] = entry;
      await saveChatsLocal(uid, chatsMap);
      cloudRelay.publishInbox(peerUid, 'messages_read', { readerUid: uid });
      realtimeHub.emit('messages_read', { readerUid: uid });
    }
  }
}

export function getLocalIceServers(): IceServerConfig[] {
  return [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
        'stun:stun.cloudflare.com:3478',
        'stun:a.relay.metered.ca:80',
      ],
    },
    // Relays the call when a direct connection is impossible (common on mobile data)
    ...(ENV.turnServerUrl
      ? [
          {
            urls: ENV.turnServerUrl,
            username: ENV.turnUsername,
            credential: ENV.turnCredential,
          },
        ]
      : []),
  ];
}
