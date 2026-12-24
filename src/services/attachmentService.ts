import { NativeModules } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import type { ChatAttachment, ChatMessage } from '../types/models';
import { cloudRelay } from './cloudRelayService';
import { fetchChatMessagesServer, isCloudMode, realtimeHub } from './localServerService';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const CHUNK_BYTES = 32 * 1024;
/** Chunks requested at a time, so a slow connection is never flooded. */
const WINDOW = 8;
const RETRY_MS = 10_000;
const MAX_RETRIES = 4;

export interface TransferStatus {
  state: 'missing' | 'downloading' | 'ready' | 'failed';
  progress: number;
  path: string | null;
}

interface Download {
  msg: ChatMessage;
  size: number;
  total: number;
  received: Set<number>;
  retries: number;
  timer: ReturnType<typeof setTimeout> | null;
}

const native = () => NativeModules.AttachmentModule;
const downloads = new Map<string, Download>();
const watchers = new Map<string, Set<(status: TransferStatus) => void>>();

export function newMessageId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function requireCloud(): void {
  if (!isCloudMode()) {
    throw new Error('Photos and files can be sent only in Global Cloud mode.');
  }
}

export async function pickPhoto(id: string, source: 'camera' | 'gallery') {
  requireCloud();
  const options = { mediaType: 'photo', maxWidth: 1280, maxHeight: 1280, quality: 0.7 } as const;
  const res =
    source === 'camera' ? await launchCamera(options) : await launchImageLibrary(options);
  if (res.errorCode) {
    throw new Error(res.errorMessage || 'Could not open the photo.');
  }
  const asset = res.assets?.[0];
  if (!asset?.uri) {
    return null;
  }
  const file = await native().importFile(id, asset.uri, MAX_ATTACHMENT_BYTES);
  const attachment: ChatAttachment = {
    kind: 'image',
    name: asset.fileName || 'photo.jpg',
    size: file.size,
    mime: asset.type || 'image/jpeg',
    width: asset.width,
    height: asset.height,
  };
  return attachment;
}

export async function pickDocument(id: string): Promise<ChatAttachment | null> {
  requireCloud();
  const file = await native().pickFile(id, MAX_ATTACHMENT_BYTES);
  return file ? { kind: 'file', name: file.name, size: file.size, mime: file.mime } : null;
}

export async function pickContact(): Promise<ChatAttachment | null> {
  const contact = await native().pickContact();
  return contact ? { kind: 'contact', name: contact.name, phone: contact.phone } : null;
}

export async function getMyLocation(): Promise<ChatAttachment> {
  const coords = await NativeModules.LocationModule.getCurrentLocation();
  return { kind: 'location', latitude: coords.latitude, longitude: coords.longitude };
}

/** Shown in the chat list, and by clients that do not know attachments. */
export function attachmentText(a: ChatAttachment): string {
  switch (a.kind) {
    case 'image':
      return '📷 Photo';
    case 'file':
      return `📄 ${a.name}`;
    case 'contact':
      return `👤 ${a.name}: ${a.phone}`;
    case 'location':
      return `📍 Location: https://maps.google.com/?q=${a.latitude},${a.longitude}`;
  }
}

export function openAttachment(msg: ChatMessage): Promise<void> {
  const a = msg.attachment;
  if (a?.kind !== 'image' && a?.kind !== 'file') {
    return Promise.resolve();
  }
  return native().open(msg.id, a.name, a.mime);
}

function publish(id: string, status: TransferStatus): void {
  watchers.get(id)?.forEach(fn => fn(status));
}

export function watchAttachment(
  msg: ChatMessage,
  onStatus: (status: TransferStatus) => void,
): () => void {
  const set = watchers.get(msg.id) ?? new Set();
  set.add(onStatus);
  watchers.set(msg.id, set);

  const running = downloads.get(msg.id);
  if (running) {
    onStatus({ state: 'downloading', progress: progressOf(running), path: null });
  } else {
    native()
      ?.getPath(msg.id)
      .then((path: string | null) => {
        if (set.has(onStatus) && !downloads.has(msg.id)) {
          onStatus({ state: path ? 'ready' : 'missing', progress: 0, path });
        }
      })
      .catch(() => {});
  }
  return () => {
    set.delete(onStatus);
    if (set.size === 0 && watchers.get(msg.id) === set) {
      watchers.delete(msg.id);
    }
  };
}

const progressOf = (d: Download) => Math.round((d.received.size / d.total) * 100);

function stopDownload(d: Download): void {
  if (d.timer) {
    clearTimeout(d.timer);
  }
  downloads.delete(d.msg.id);
}

function missingChunks(d: Download): number[] {
  const list: number[] = [];
  for (let i = 0; i < d.total && list.length < WINDOW; i += 1) {
    if (!d.received.has(i)) {
      list.push(i);
    }
  }
  return list;
}

function requestChunks(d: Download): void {
  if (d.timer) {
    clearTimeout(d.timer);
  }
  cloudRelay.publishInbox(d.msg.fromUid, 'attachment_request', {
    messageId: d.msg.id,
    byUid: d.msg.toUid,
    indexes: missingChunks(d),
  });
  d.timer = setTimeout(() => {
    d.retries += 1;
    if (d.retries > MAX_RETRIES) {
      stopDownload(d);
      publish(d.msg.id, { state: 'failed', progress: 0, path: null });
    } else {
      requestChunks(d);
    }
  }, RETRY_MS);
}

/** Fetches the file from the sender's phone, which must be online. */
export function downloadAttachment(msg: ChatMessage): void {
  const a = msg.attachment;
  if ((a?.kind !== 'image' && a?.kind !== 'file') || downloads.has(msg.id)) {
    return;
  }
  // The size comes from the other phone; never accept more than we would send
  if (!Number.isInteger(a.size) || a.size <= 0 || a.size > MAX_ATTACHMENT_BYTES) {
    publish(msg.id, { state: 'failed', progress: 0, path: null });
    return;
  }
  const d: Download = {
    msg,
    size: a.size,
    total: Math.ceil(a.size / CHUNK_BYTES),
    received: new Set(),
    retries: 0,
    timer: null,
  };
  downloads.set(msg.id, d);
  publish(msg.id, { state: 'downloading', progress: 0, path: null });
  requestChunks(d);
}

async function handleChunk(data: any): Promise<void> {
  const d = downloads.get(String(data?.messageId));
  const index = data?.index;
  if (!d || !Number.isInteger(index) || index < 0 || index >= d.total || d.received.has(index)) {
    return;
  }
  await native().writeChunk(d.msg.id, index, CHUNK_BYTES, String(data.data));
  if (downloads.get(d.msg.id) !== d || d.received.has(index)) {
    return;
  }
  d.received.add(index);
  d.retries = 0;

  if (d.received.size === d.total) {
    stopDownload(d);
    try {
      const path = await native().finishDownload(d.msg.id, d.size);
      publish(d.msg.id, { state: 'ready', progress: 100, path });
    } catch {
      publish(d.msg.id, { state: 'failed', progress: 0, path: null });
    }
    return;
  }
  publish(d.msg.id, { state: 'downloading', progress: progressOf(d), path: null });
  if (d.received.size % WINDOW === 0) {
    requestChunks(d);
  }
}

async function handleRequest(myUid: string, data: any): Promise<void> {
  const byUid = String(data?.byUid ?? '');
  const { messages } = await fetchChatMessagesServer(myUid, byUid);
  // Only files that we sent to exactly this person
  const msg = messages.find(m => m.id === data?.messageId && m.fromUid === myUid);
  if (!msg?.attachment || !Array.isArray(data.indexes)) {
    return;
  }
  for (const index of data.indexes.slice(0, WINDOW)) {
    if (Number.isInteger(index)) {
      const chunk = await native().readChunk(msg.id, index, CHUNK_BYTES);
      cloudRelay.publishInbox(msg.toUid, 'attachment_chunk', {
        messageId: msg.id,
        index,
        data: chunk,
      });
    }
  }
}

/** Keeps answering file requests while the user is signed in. */
export function startAttachmentTransfers(myUid: string): () => void {
  return realtimeHub.subscribe((event, data) => {
    if (event === 'attachment_request') {
      handleRequest(myUid, data).catch(() => {});
    } else if (event === 'attachment_chunk') {
      handleChunk(data).catch(() => {});
    }
  });
}
