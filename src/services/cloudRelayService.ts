/* eslint-disable no-bitwise */
import type { UserProfile } from '../types/models';

const TOPIC_PREFIX = 'connectcall_app_v2';
const CLOUD_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

export type RelayMessageHandler = (topic: string, payload: any) => void;

function encodeUtf8(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        const cp = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        bytes.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f),
        );
        i += 1;
        continue;
      }
      bytes.push(0xef, 0xbf, 0xbd);
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

function decodeUtf8(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
      i += 1;
    } else if ((b0 & 0xe0) === 0xc0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f));
      i += 2;
    } else if ((b0 & 0xf0) === 0xe0 && i + 2 < bytes.length) {
      out += String.fromCharCode(
        ((b0 & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f),
      );
      i += 3;
    } else if ((b0 & 0xf8) === 0xf0 && i + 3 < bytes.length) {
      const cp =
        ((b0 & 0x07) << 18) |
        ((bytes[i + 1] & 0x3f) << 12) |
        ((bytes[i + 2] & 0x3f) << 6) |
        (bytes[i + 3] & 0x3f);
      const offset = cp - 0x10000;
      out += String.fromCharCode(
        0xd800 + (offset >> 10),
        0xdc00 + (offset & 0x3ff),
      );
      i += 4;
    } else {
      i += 1;
    }
  }
  return out;
}

function encodeVarint(len: number): number[] {
  const out: number[] = [];
  let n = len;
  do {
    let digit = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) {
      digit |= 0x80;
    }
    out.push(digit);
  } while (n > 0);
  return out;
}

function encodeMqttString(str: string): Uint8Array {
  const data = encodeUtf8(str);
  const out = new Uint8Array(2 + data.length);
  out[0] = (data.length >> 8) & 0xff;
  out[1] = data.length & 0xff;
  out.set(data, 2);
  return out;
}

function concatArrays(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach(p => {
    out.set(p, offset);
    offset += p.length;
  });
  return out;
}

function buildPacket(headerByte: number, payload: Uint8Array): ArrayBuffer {
  const rem = new Uint8Array(encodeVarint(payload.length));
  const full = new Uint8Array(1 + rem.length + payload.length);
  full[0] = headerByte;
  full.set(rem, 1);
  full.set(payload, 1 + rem.length);
  return full.buffer;
}

function buildConnectPacket(clientId: string): ArrayBuffer {
  const varHeader = new Uint8Array([0, 4, 77, 81, 84, 84, 4, 0x02, 0, 30]);
  const clientBytes = encodeMqttString(clientId);
  return buildPacket(0x10, concatArrays(varHeader, clientBytes));
}

function buildSubscribePacket(packetId: number, topics: string[]): ArrayBuffer {
  const idBytes = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const subEntries = topics.map(t => concatArrays(encodeMqttString(t), new Uint8Array([0])));
  return buildPacket(0x82, concatArrays(idBytes, ...subEntries));
}

function buildPublishPacket(topic: string, text: string, retain = false): ArrayBuffer {
  const header = retain ? 0x31 : 0x30;
  return buildPacket(header, concatArrays(encodeMqttString(topic), encodeUtf8(text)));
}

export class CloudRelayClient {
  private ws: any = null;
  private uid: string | null = null;
  private profile: UserProfile | null = null;
  private connected = false;
  private intentionallyClosed = false;
  private brokerIndex = 0;
  private packetSeq = 1;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private presenceTimer: ReturnType<typeof setInterval> | null = null;
  private rxBuffer: Uint8Array = new Uint8Array(0);
  private pendingOutbox: Array<{ topic: string; body: string; retain: boolean }> = [];
  private listeners = new Set<RelayMessageHandler>();

  public subscribe(handler: RelayMessageHandler): () => void {
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public connect(uid: string, profile?: UserProfile | null): void {
    if (profile) {
      this.profile = profile;
    }
    if (this.uid === uid && this.ws && this.ws.readyState <= 1) {
      if (profile && this.connected) {
        this.publishPresence(profile, true);
      }
      return;
    }
    this.disconnect(false);
    this.uid = uid;
    this.intentionallyClosed = false;
    this.openSocket();
  }

  public disconnect(publishOffline = true): void {
    if (publishOffline && this.connected && this.profile) {
      this.publishPresence(this.profile, false);
    }
    this.intentionallyClosed = true;
    this.connected = false;
    this.uid = null;
    this.rxBuffer = new Uint8Array(0);
    this.clearTimers();
    if (this.ws) {
      try {
        if (this.ws.readyState === 1) {
          this.ws.send(new Uint8Array([0xe0, 0x00]).buffer);
        }
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }
  }

  public publishPresence(profile: UserProfile, online = true): void {
    this.profile = profile;
    const payload: UserProfile = {
      ...profile,
      isOnline: online,
      lastSeen: Date.now(),
    };
    this.publishRaw(`${TOPIC_PREFIX}/presence/${profile.uid}`, payload, true);
  }

  public publishInbox(toUid: string, event: string, data: unknown): void {
    this.publishRaw(`${TOPIC_PREFIX}/inbox/${toUid}`, { event, data }, false);
  }

  private publishRaw(topic: string, data: unknown, retain: boolean): void {
    const body = JSON.stringify(data);
    if (!this.connected || !this.ws || this.ws.readyState !== 1) {
      if (this.pendingOutbox.length >= 60) {
        this.pendingOutbox.shift();
      }
      this.pendingOutbox.push({ topic, body, retain });
      return;
    }
    try {
      this.ws.send(buildPublishPacket(topic, body, retain));
    } catch {
      // Queue on transient failure
    }
  }

  private flushOutbox(): void {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) {
      return;
    }
    const items = [...this.pendingOutbox];
    this.pendingOutbox = [];
    items.forEach(item => {
      try {
        this.ws.send(buildPublishPacket(item.topic, item.body, item.retain));
      } catch {
        // Ignore
      }
    });
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.presenceTimer) {
      clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
  }

  private openSocket(): void {
    if (!this.uid || this.intentionallyClosed) {
      return;
    }
    const WsCtor = (globalThis as any).WebSocket;
    if (!WsCtor) {
      return;
    }

    const url = CLOUD_BROKERS[this.brokerIndex % CLOUD_BROKERS.length];
    try {
      const sock = new WsCtor(url, 'mqtt');
      sock.binaryType = 'arraybuffer';
      this.ws = sock;

      sock.onopen = () => {
        if (this.ws !== sock || !this.uid) {
          return;
        }
        const suffix = Math.random().toString(36).slice(2, 8);
        const clientId = `cc_${suffix}_${Date.now().toString(36).slice(-4)}`;
        sock.send(buildConnectPacket(clientId));
      };

      sock.onmessage = (evt: { data?: unknown }) => {
        if (!evt.data) {
          return;
        }
        const chunk =
          evt.data instanceof ArrayBuffer
            ? new Uint8Array(evt.data)
            : typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(evt.data)
              ? new Uint8Array(evt.data.buffer, evt.data.byteOffset, evt.data.byteLength)
              : null;
        if (!chunk) {
          return;
        }
        this.rxBuffer = concatArrays(this.rxBuffer, chunk);
        this.consumeBuffer();
      };

      sock.onerror = () => {
        // Handle switch in onclose
      };

      sock.onclose = () => {
        const wasConnected = this.connected;
        if (this.ws === sock) {
          this.ws = null;
        }
        this.connected = false;
        this.clearTimers();
        if (!this.intentionallyClosed && this.uid) {
          if (!wasConnected) {
            this.brokerIndex = (this.brokerIndex + 1) % CLOUD_BROKERS.length;
          }
          this.reconnectTimer = setTimeout(() => {
            this.openSocket();
          }, wasConnected ? 1800 : 2800);
        }
      };
    } catch {
      this.brokerIndex = (this.brokerIndex + 1) % CLOUD_BROKERS.length;
      this.reconnectTimer = setTimeout(() => {
        this.openSocket();
      }, 3000);
    }
  }

  private consumeBuffer(): void {
    while (this.rxBuffer.length >= 2) {
      let multiplier = 1;
      let remLen = 0;
      let idx = 1;
      let hasFullHeader = false;

      while (idx < this.rxBuffer.length && idx <= 4) {
        const digit = this.rxBuffer[idx];
        remLen += (digit & 0x7f) * multiplier;
        multiplier *= 128;
        idx += 1;
        if ((digit & 0x80) === 0) {
          hasFullHeader = true;
          break;
        }
      }

      if (!hasFullHeader) {
        return;
      }

      const packetEnd = idx + remLen;
      if (this.rxBuffer.length < packetEnd) {
        return;
      }

      const headerByte = this.rxBuffer[0];
      const body = this.rxBuffer.slice(idx, packetEnd);
      this.rxBuffer = this.rxBuffer.slice(packetEnd);

      this.handlePacket(headerByte, body);
    }
  }

  private handlePacket(headerByte: number, body: Uint8Array): void {
    const packetType = headerByte >> 4;

    if (packetType === 2) {
      // CONNACK
      if (body.length >= 2 && body[1] === 0 && this.ws && this.uid) {
        this.connected = true;
        this.packetSeq = (this.packetSeq + 1) & 0xffff || 1;
        this.ws.send(
          buildSubscribePacket(this.packetSeq, [
            `${TOPIC_PREFIX}/inbox/${this.uid}`,
            `${TOPIC_PREFIX}/presence/+`,
          ]),
        );

        this.clearTimers();
        this.pingTimer = setInterval(() => {
          if (this.ws && this.ws.readyState === 1) {
            try {
              this.ws.send(new Uint8Array([0xc0, 0x00]).buffer);
            } catch {
              // Ignore
            }
          }
        }, 24_000);

        this.presenceTimer = setInterval(() => {
          if (this.profile && this.connected) {
            this.publishPresence(this.profile, true);
          }
        }, 35_000);

        if (this.profile) {
          this.publishPresence(this.profile, true);
        }
        this.flushOutbox();
      }
      return;
    }

    if (packetType === 3) {
      // PUBLISH
      if (body.length < 2) {
        return;
      }
      const topicLen = (body[0] << 8) | body[1];
      let offset = 2 + topicLen;
      if (offset > body.length) {
        return;
      }
      const topic = decodeUtf8(body.slice(2, offset));
      const qos = (headerByte >> 1) & 0x03;
      if (qos > 0) {
        offset += 2;
      }
      if (offset > body.length) {
        return;
      }
      const rawText = decodeUtf8(body.slice(offset));
      try {
        const parsed = JSON.parse(rawText);
        this.listeners.forEach(fn => {
          try {
            fn(topic, parsed);
          } catch {
            // Ignore listener failure
          }
        });
      } catch {
        // Ignore malformed JSON
      }
    }
  }
}

export const cloudRelay = new CloudRelayClient();
