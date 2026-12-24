/* eslint-env node */
/* global BigInt */
/* eslint-disable no-bitwise */
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');

const PORT = Number(process.env.PORT || 3456);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'db.json');

const TERMINAL_STATUSES = new Set([
  'rejected',
  'busy',
  'missed',
  'ended',
  'cancelled',
  'failed',
]);

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = {
      users: {},
      contacts: {},
      calls: {},
      history: {},
      messages: {},
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function loadDb() {
  ensureDb();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: parsed.users || {},
      contacts: parsed.contacts || {},
      calls: parsed.calls || {},
      history: parsed.history || {},
      messages: parsed.messages || {},
    };
  } catch {
    return { users: {}, contacts: {}, calls: {}, history: {}, messages: {} };
  }
}

let db = loadDb();

function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

// Active SSE & WebSocket connections keyed by uid -> Set
const sseClients = new Map();
const wsClients = new Map();

function normalizePhoneNumber(raw, defaultCountryCode = '+91') {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!digitsOnly) return '';
  if (hasPlus) return `+${digitsOnly}`;
  if (digitsOnly.startsWith('00')) return `+${digitsOnly.slice(2)}`;
  const localDigits = digitsOnly.replace(/^0+/, '');
  const prefix = defaultCountryCode.startsWith('+')
    ? defaultCountryCode
    : `+${defaultCountryCode}`;
  return `${prefix}${localDigits}`;
}

function isValidE164Phone(phone) {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}

function isUserOnline(uid) {
  const sseSet = sseClients.get(uid);
  const wsSet = wsClients.get(uid);
  return Boolean((sseSet && sseSet.size > 0) || (wsSet && wsSet.size > 0));
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    uid: user.uid,
    phoneNumber: user.phoneNumber,
    displayName: user.displayName,
    photoURL: user.photoURL || null,
    about: user.about || 'Available on ConnectCall',
    isOnline: isUserOnline(user.uid),
    lastSeen: user.lastSeen || Date.now(),
    activeCallId: user.activeCallId || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function findUserByPhone(phoneNumber) {
  const normalized = normalizePhoneNumber(phoneNumber);
  return Object.values(db.users).find(u => u.phoneNumber === normalized) || null;
}

function getChatKey(uidA, uidB) {
  return [String(uidA), String(uidB)].sort().join('_');
}

function sendWsFrame(socket, opcode, dataBuffer) {
  const len = dataBuffer.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  try {
    socket.write(Buffer.concat([header, dataBuffer]));
  } catch {
    // Socket closed
  }
}

function sendSse(uid, eventName, data) {
  const sseSet = sseClients.get(uid);
  const wsSet = wsClients.get(uid);
  let sent = false;

  if (sseSet && sseSet.size > 0) {
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseSet) {
      try {
        res.write(payload);
        sent = true;
      } catch {
        // Closed socket cleanup handled on close event
      }
    }
  }

  if (wsSet && wsSet.size > 0) {
    const buf = Buffer.from(JSON.stringify({ event: eventName, data }), 'utf8');
    for (const sock of wsSet) {
      sendWsFrame(sock, 0x1, buf);
      sent = true;
    }
  }

  return sent;
}

function broadcastPresence(uid) {
  const user = db.users[uid];
  if (!user) return;
  const payload = {
    uid,
    isOnline: isUserOnline(uid),
    lastSeen: user.lastSeen,
  };
  const allUids = new Set([...sseClients.keys(), ...wsClients.keys()]);
  for (const targetUid of allUids) {
    sendSse(targetUid, 'presence', payload);
  }
}

function finalizeCallHistory(call) {
  if (!call || call.historyRecorded) return;
  const endedAt = call.endedAt || Date.now();
  const durationSeconds =
    call.answeredAt && endedAt > call.answeredAt
      ? Math.floor((endedAt - call.answeredAt) / 1000)
      : 0;
  const historyStatus =
    call.status === 'ended' && call.answeredAt ? 'completed' : call.status;

  if (!db.history[call.callerId]) db.history[call.callerId] = [];
  if (!db.history[call.calleeId]) db.history[call.calleeId] = [];

  db.history[call.callerId].unshift({
    callId: call.callId,
    peerUid: call.calleeId,
    peerName: call.calleeName,
    peerPhone: call.calleePhone,
    peerPhotoURL: call.calleePhotoURL,
    type: call.type,
    direction: 'outgoing',
    status: historyStatus,
    startedAt: call.createdAt,
    endedAt,
    durationSeconds,
  });

  db.history[call.calleeId].unshift({
    callId: call.callId,
    peerUid: call.callerId,
    peerName: call.callerName,
    peerPhone: call.callerPhone,
    peerPhotoURL: call.callerPhotoURL,
    type: call.type,
    direction: 'incoming',
    status: historyStatus,
    startedAt: call.createdAt,
    endedAt,
    durationSeconds,
  });

  if (db.users[call.callerId]) {
    db.users[call.callerId].activeCallId = null;
  }
  if (db.users[call.calleeId]) {
    db.users[call.calleeId].activeCallId = null;
  }

  call.endedAt = endedAt;
  call.historyRecorded = true;
  saveDb();

  sendSse(call.callerId, 'history_updated', { callId: call.callId });
  sendSse(call.calleeId, 'history_updated', { callId: call.callId });
}

function sendJson(res, statusCode, body) {
  const json = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(json);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.apk': 'application/vnd.android.package-archive',
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      const allOnline = new Set([...sseClients.keys(), ...wsClients.keys()]);
      return sendJson(res, 200, { ok: true, onlineUsers: allOnline.size });
    }

    if (pathname === '/api/network-info' && req.method === 'GET') {
      const nets = os.networkInterfaces();
      const ips = [];
      for (const iface of Object.values(nets)) {
        for (const net of iface || []) {
          if (net.family === 'IPv4' && !net.internal) {
            ips.push(net.address);
          }
        }
      }
      return sendJson(res, 200, {
        port: PORT,
        urls: ips.map(ip => `http://${ip}:${PORT}`),
      });
    }

    if (pathname === '/download/apk' && (req.method === 'GET' || req.method === 'HEAD')) {
      const candidates = [
        path.join(__dirname, '..', 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
        path.join(__dirname, '..', 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
      ];
      const found = candidates.find(p => fs.existsSync(p));
      if (!found) {
        return sendJson(res, 404, {
          error: 'No APK built yet. Install JDK 17, Android SDK, and android/app/google-services.json, then run gradlew assembleRelease.',
        });
      }
      const stat = fs.statSync(found);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': 'attachment; filename="ConnectCall.apk"',
        'Content-Length': String(stat.size),
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(found).pipe(res);
      return;
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      const uid = url.searchParams.get('uid');
      if (!uid || !db.users[uid]) {
        return sendJson(res, 404, { error: 'User not found' });
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ uid, ts: Date.now() })}\n\n`);

      if (!sseClients.has(uid)) {
        sseClients.set(uid, new Set());
      }
      sseClients.get(uid).add(res);
      db.users[uid].lastSeen = Date.now();
      saveDb();
      broadcastPresence(uid);

      const keepAlive = setInterval(() => {
        try {
          res.write(`: ping ${Date.now()}\n\n`);
        } catch {
          clearInterval(keepAlive);
        }
      }, 20000);

      req.on('close', () => {
        clearInterval(keepAlive);
        const set = sseClients.get(uid);
        if (set) {
          set.delete(res);
          if (set.size === 0) {
            sseClients.delete(uid);
          }
        }
        if (db.users[uid]) {
          db.users[uid].lastSeen = Date.now();
          // Clean up stuck active call if user closed tab abruptly
          const activeId = db.users[uid].activeCallId;
          if (activeId && db.calls[activeId] && !TERMINAL_STATUSES.has(db.calls[activeId].status)) {
            const activeCall = db.calls[activeId];
            if (!isUserOnline(uid)) {
              activeCall.status = 'ended';
              activeCall.endedAt = Date.now();
              activeCall.endedBy = uid;
              finalizeCallHistory(activeCall);
              const peerUid = activeCall.callerId === uid ? activeCall.calleeId : activeCall.callerId;
              sendSse(peerUid, 'call_status', {
                callId: activeId,
                status: 'ended',
                endedBy: uid,
              });
            }
          }
          saveDb();
          broadcastPresence(uid);
        }
      });
      return;
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const normalized = normalizePhoneNumber(body.phoneNumber, body.countryCode || '+91');
      if (!isValidE164Phone(normalized)) {
        return sendJson(res, 400, {
          error: 'Please enter a valid mobile number with country code (e.g. +919876543210).',
        });
      }

      let user = findUserByPhone(normalized);
      let isNew = false;
      const now = Date.now();
      if (!user) {
        isNew = true;
        const uid = randomUUID();
        user = {
          uid,
          phoneNumber: normalized,
          displayName: String(body.displayName || '').trim() || `User ${normalized.slice(-4)}`,
          photoURL: null,
          about: 'Available on ConnectCall',
          lastSeen: now,
          activeCallId: null,
          createdAt: now,
          updatedAt: now,
        };
        db.users[uid] = user;
        saveDb();
      } else if (body.displayName && String(body.displayName).trim()) {
        user.displayName = String(body.displayName).trim();
        user.updatedAt = now;
        saveDb();
      }

      return sendJson(res, 200, { user: sanitizeUser(user), isNew });
    }

    if (pathname === '/api/users/profile' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const user = db.users[body.uid];
      if (!user) {
        return sendJson(res, 404, { error: 'User not found.' });
      }
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        user.displayName = body.displayName.trim();
      }
      if (typeof body.about === 'string') {
        user.about = body.about.trim() || 'Available on ConnectCall';
      }
      user.updatedAt = Date.now();
      saveDb();
      return sendJson(res, 200, { user: sanitizeUser(user) });
    }

    if (pathname === '/api/users/search' && req.method === 'GET') {
      const q = String(url.searchParams.get('q') || '').trim();
      const excludeUid = url.searchParams.get('excludeUid') || '';
      if (!q) {
        return sendJson(res, 200, { users: [] });
      }
      const normalized = normalizePhoneNumber(q);
      const qLower = q.toLowerCase();
      const digitsOnly = q.replace(/\D/g, '');
      const matches = Object.values(db.users)
        .filter(u => {
          if (u.uid === excludeUid) return false;
          if (u.phoneNumber === normalized) return true;
          if (digitsOnly && u.phoneNumber.includes(digitsOnly)) return true;
          return u.displayName.toLowerCase().includes(qLower);
        })
        .map(sanitizeUser);
      return sendJson(res, 200, { users: matches });
    }

    if (pathname === '/api/users/online' && req.method === 'GET') {
      const excludeUid = url.searchParams.get('excludeUid') || '';
      const users = Object.values(db.users)
        .filter(u => u.uid !== excludeUid)
        .map(sanitizeUser)
        .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || b.lastSeen - a.lastSeen);
      return sendJson(res, 200, { users });
    }

    if (pathname.startsWith('/api/users/') && req.method === 'GET') {
      const uid = pathname.split('/').pop();
      const user = db.users[uid];
      if (!user) return sendJson(res, 404, { error: 'User not found' });
      return sendJson(res, 200, { user: sanitizeUser(user) });
    }

    if (pathname === '/api/contacts' && req.method === 'GET') {
      const uid = url.searchParams.get('uid');
      if (!uid) return sendJson(res, 400, { error: 'uid is required' });
      const list = db.contacts[uid] || [];
      const enriched = list
        .map(c => {
          const live = db.users[c.uid];
          if (!live) return c;
          return {
            ...c,
            displayName: live.displayName,
            phoneNumber: live.phoneNumber,
            photoURL: live.photoURL || null,
            isOnline: isUserOnline(live.uid),
            lastSeen: live.lastSeen,
          };
        })
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      return sendJson(res, 200, { contacts: enriched });
    }

    if (pathname === '/api/contacts' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { uid, targetUid, phoneNumber } = body;
      if (!uid || !db.users[uid]) {
        return sendJson(res, 404, { error: 'User not found.' });
      }
      const target = targetUid
        ? db.users[targetUid]
        : findUserByPhone(phoneNumber);
      if (!target) {
        return sendJson(res, 404, { error: 'Target user not registered on ConnectCall.' });
      }
      if (target.uid === uid) {
        return sendJson(res, 400, { error: 'Cannot add yourself as a contact.' });
      }
      if (!db.contacts[uid]) db.contacts[uid] = [];
      const exists = db.contacts[uid].some(c => c.uid === target.uid);
      if (!exists) {
        db.contacts[uid].push({
          uid: target.uid,
          displayName: target.displayName,
          phoneNumber: target.phoneNumber,
          photoURL: target.photoURL || null,
          addedAt: Date.now(),
        });
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/contacts' && req.method === 'DELETE') {
      const body = await readJsonBody(req);
      const { uid, contactUid } = body;
      if (db.contacts[uid]) {
        db.contacts[uid] = db.contacts[uid].filter(c => c.uid !== contactUid);
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/calls/history' && req.method === 'GET') {
      const uid = url.searchParams.get('uid');
      if (!uid) return sendJson(res, 400, { error: 'uid is required' });
      const items = (db.history[uid] || []).slice(0, 50);
      return sendJson(res, 200, { history: items });
    }

    if (pathname.startsWith('/api/calls/history/') && req.method === 'DELETE') {
      const callId = pathname.split('/').pop();
      const uid = url.searchParams.get('uid');
      if (uid && db.history[uid]) {
        db.history[uid] = db.history[uid].filter(h => h.callId !== callId);
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/chats' && req.method === 'GET') {
      const uid = url.searchParams.get('uid');
      if (!uid || !db.users[uid]) {
        return sendJson(res, 404, { error: 'User not found' });
      }
      const threads = [];
      for (const [chatKey, msgs] of Object.entries(db.messages || {})) {
        if (!Array.isArray(msgs) || msgs.length === 0) continue;
        const parts = chatKey.split('_');
        if (!parts.includes(uid)) continue;
        const peerUid = parts[0] === uid ? parts[1] : parts[0];
        const peer = db.users[peerUid];
        if (!peer) continue;
        const lastMessage = msgs[msgs.length - 1];
        const unreadCount = msgs.filter(m => m.toUid === uid && !m.readAt).length;
        threads.push({
          chatKey,
          peer: sanitizeUser(peer),
          lastMessage,
          unreadCount,
        });
      }
      threads.sort((a, b) => (b.lastMessage?.createdAt || 0) - (a.lastMessage?.createdAt || 0));
      return sendJson(res, 200, { chats: threads });
    }

    if (pathname === '/api/chats/messages' && req.method === 'GET') {
      const uid = url.searchParams.get('uid');
      const peerUid = url.searchParams.get('peerUid');
      if (!uid || !peerUid || !db.users[uid] || !db.users[peerUid]) {
        return sendJson(res, 404, { error: 'User not found' });
      }
      const chatKey = getChatKey(uid, peerUid);
      const msgs = db.messages[chatKey] || [];
      const now = Date.now();
      let marked = false;
      for (const m of msgs) {
        if (m.toUid === uid && !m.readAt) {
          m.readAt = now;
          marked = true;
        }
      }
      if (marked) {
        saveDb();
        sendSse(peerUid, 'messages_read', { chatKey, byUid: uid, readAt: now });
      }
      return sendJson(res, 200, {
        chatKey,
        peer: sanitizeUser(db.users[peerUid]),
        messages: msgs.slice(-200),
      });
    }

    if (pathname === '/api/chats/send' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { fromUid, toUid, toPhone, text } = body;
      const sender = db.users[fromUid];
      if (!sender) {
        return sendJson(res, 401, { error: 'Sender account not found.' });
      }
      let receiver = toUid ? db.users[toUid] : null;
      if (!receiver && toPhone) {
        receiver = findUserByPhone(toPhone);
      }
      if (!receiver) {
        return sendJson(res, 404, { error: 'Recipient not found on ConnectCall.' });
      }
      if (receiver.uid === sender.uid) {
        return sendJson(res, 400, { error: 'Cannot message your own account.' });
      }
      const cleanText = String(text || '').trim();
      if (!cleanText) {
        return sendJson(res, 400, { error: 'Message cannot be empty.' });
      }

      const chatKey = getChatKey(sender.uid, receiver.uid);
      if (!db.messages[chatKey]) db.messages[chatKey] = [];
      const msg = {
        id: randomUUID(),
        chatKey,
        fromUid: sender.uid,
        fromName: sender.displayName,
        fromPhone: sender.phoneNumber,
        toUid: receiver.uid,
        text: cleanText.slice(0, 2000),
        createdAt: Date.now(),
        readAt: null,
      };
      db.messages[chatKey].push(msg);
      if (db.messages[chatKey].length > 500) {
        db.messages[chatKey] = db.messages[chatKey].slice(-500);
      }
      saveDb();

      sendSse(receiver.uid, 'chat_message', msg);
      sendSse(sender.uid, 'chat_message', msg);

      return sendJson(res, 200, { message: msg });
    }

    if (pathname === '/api/chats/typing' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { fromUid, toUid, isTyping } = body;
      if (fromUid && toUid && db.users[fromUid] && db.users[toUid]) {
        sendSse(toUid, 'chat_typing', {
          fromUid,
          isTyping: Boolean(isTyping),
          ts: Date.now(),
        });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/chats/read' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { uid, peerUid } = body;
      if (!uid || !peerUid) {
        return sendJson(res, 400, { error: 'uid and peerUid required' });
      }
      const chatKey = getChatKey(uid, peerUid);
      const msgs = db.messages[chatKey] || [];
      const now = Date.now();
      let marked = false;
      for (const m of msgs) {
        if (m.toUid === uid && !m.readAt) {
          m.readAt = now;
          marked = true;
        }
      }
      if (marked) {
        saveDb();
        sendSse(peerUid, 'messages_read', { chatKey, byUid: uid, readAt: now });
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/calls/initiate' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { callerUid, calleeUid, calleePhone, callType } = body;
      if (callType !== 'audio' && callType !== 'video') {
        return sendJson(res, 400, { error: 'callType must be audio or video.' });
      }
      const caller = db.users[callerUid];
      if (!caller) {
        return sendJson(res, 401, { error: 'Caller account not found.' });
      }

      let callee = calleeUid ? db.users[calleeUid] : null;
      if (!callee && calleePhone) {
        callee = findUserByPhone(calleePhone);
      }

      if (!callee) {
        return sendJson(res, 404, {
          code: 'not-found',
          error: 'This number is not signed into ConnectCall yet. Open a 2nd phone/tab with this number to call it.',
        });
      }

      if (callee.uid === caller.uid) {
        return sendJson(res, 400, { error: 'You cannot call your own number.' });
      }

      if (!isUserOnline(callee.uid)) {
        return sendJson(res, 409, {
          code: 'offline',
          callee: sanitizeUser(callee),
          error: `${callee.displayName} (${callee.phoneNumber}) is currently offline. Open their number in a 2nd phone/tab to ring them.`,
        });
      }

      if (callee.activeCallId && db.calls[callee.activeCallId]) {
        const existing = db.calls[callee.activeCallId];
        if (!TERMINAL_STATUSES.has(existing.status)) {
          return sendJson(res, 200, {
            callId: randomUUID(),
            status: 'busy',
            callee: sanitizeUser(callee),
          });
        }
      }

      const callId = randomUUID();
      const now = Date.now();
      const callDoc = {
        callId,
        callerId: caller.uid,
        callerName: caller.displayName,
        callerPhone: caller.phoneNumber,
        callerPhotoURL: caller.photoURL || null,
        calleeId: callee.uid,
        calleeName: callee.displayName,
        calleePhone: callee.phoneNumber,
        calleePhotoURL: callee.photoURL || null,
        type: callType,
        status: 'ringing',
        createdAt: now,
        updatedAt: now,
        answeredAt: null,
        endedAt: null,
        endedBy: null,
        historyRecorded: false,
      };

      db.calls[callId] = callDoc;
      caller.activeCallId = callId;
      callee.activeCallId = callId;
      saveDb();

      sendSse(callee.uid, 'incoming_call', {
        callId,
        callerId: caller.uid,
        callerName: caller.displayName,
        callerPhone: caller.phoneNumber,
        callerPhotoURL: caller.photoURL || null,
        callType,
        timestamp: now,
      });

      return sendJson(res, 200, {
        callId,
        status: 'ringing',
        callee: sanitizeUser(callee),
      });
    }

    if (pathname === '/api/calls/status' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { callId, uid, status } = body;
      const call = db.calls[callId];
      if (!call) {
        return sendJson(res, 404, { error: 'Call not found.' });
      }
      if (uid !== call.callerId && uid !== call.calleeId) {
        return sendJson(res, 403, { error: 'Not a participant of this call.' });
      }

      const now = Date.now();
      call.status = status;
      call.updatedAt = now;
      if ((status === 'accepted' || status === 'connected') && !call.answeredAt) {
        call.answeredAt = now;
      }
      if (TERMINAL_STATUSES.has(status)) {
        call.endedAt = now;
        call.endedBy = uid;
        finalizeCallHistory(call);
      } else {
        saveDb();
      }

      const payload = { callId, status, updatedBy: uid, timestamp: now };
      sendSse(call.callerId, 'call_status', payload);
      sendSse(call.calleeId, 'call_status', payload);

      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/calls/signal' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { callId, fromUid, toUid, signalType, payload } = body;
      const call = db.calls[callId];
      if (!call) {
        return sendJson(res, 404, { error: 'Call not found.' });
      }
      if (fromUid !== call.callerId && fromUid !== call.calleeId) {
        return sendJson(res, 403, { error: 'Unauthorized signal sender.' });
      }
      const recipient = toUid || (fromUid === call.callerId ? call.calleeId : call.callerId);
      sendSse(recipient, 'webrtc_signal', {
        callId,
        fromUid,
        signalType,
        payload,
      });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET') {
      return serveStatic(req, res, pathname);
    }

    return sendJson(res, 404, { error: 'Route not found' });
  } catch (err) {
    console.error('[server error]', err);
    return sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.on('upgrade', (req, socket) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const key = req.headers['sec-websocket-key'];
    const uid = url.searchParams.get('uid');
    if (url.pathname !== '/ws' || !key || !uid || !db.users[uid]) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const acceptKey = createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        '\r\n',
      ].join('\r\n'),
    );

    if (!wsClients.has(uid)) {
      wsClients.set(uid, new Set());
    }
    wsClients.get(uid).add(socket);
    db.users[uid].lastSeen = Date.now();
    saveDb();
    broadcastPresence(uid);
    sendWsFrame(socket, 0x1, Buffer.from(JSON.stringify({ event: 'connected', data: { uid, ts: Date.now() } }), 'utf8'));

    const keepAlive = setInterval(() => {
      sendWsFrame(socket, 0x9, Buffer.alloc(0));
    }, 20000);

    let buffer = Buffer.alloc(0);
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const b1 = buffer[0];
        const b2 = buffer[1];
        const opcode = b1 & 0x0f;
        const masked = (b2 & 0x80) !== 0;
        let payloadLen = b2 & 0x7f;
        let offset = 2;
        if (payloadLen === 126) {
          if (buffer.length < 4) return;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) return;
          payloadLen = Number(buffer.readBigUInt64BE(2));
          offset = 10;
        }
        const maskLen = masked ? 4 : 0;
        if (buffer.length < offset + maskLen + payloadLen) return;
        const mask = masked ? buffer.subarray(offset, offset + 4) : null;
        const payload = Buffer.from(buffer.subarray(offset + maskLen, offset + maskLen + payloadLen));
        buffer = buffer.subarray(offset + maskLen + payloadLen);

        if (masked && mask) {
          for (let i = 0; i < payload.length; i++) {
            payload[i] ^= mask[i % 4];
          }
        }
        if (opcode === 0x8) {
          sendWsFrame(socket, 0x8, Buffer.alloc(0));
          socket.end();
          return;
        }
        if (opcode === 0x9) {
          sendWsFrame(socket, 0xA, payload);
        }
      }
    });

    const cleanup = () => {
      clearInterval(keepAlive);
      const set = wsClients.get(uid);
      if (set) {
        set.delete(socket);
        if (set.size === 0) wsClients.delete(uid);
      }
      if (db.users[uid]) {
        db.users[uid].lastSeen = Date.now();
        const activeId = db.users[uid].activeCallId;
        if (activeId && db.calls[activeId] && !TERMINAL_STATUSES.has(db.calls[activeId].status)) {
          const activeCall = db.calls[activeId];
          if (!isUserOnline(uid)) {
            activeCall.status = 'ended';
            activeCall.endedAt = Date.now();
            activeCall.endedBy = uid;
            finalizeCallHistory(activeCall);
            const peerUid = activeCall.callerId === uid ? activeCall.calleeId : activeCall.callerId;
            sendSse(peerUid, 'call_status', {
              callId: activeId,
              status: 'ended',
              endedBy: uid,
            });
          }
        }
        saveDb();
        broadcastPresence(uid);
      }
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  } catch {
    socket.destroy();
  }
});

server.listen(PORT, () => {
  ensureDb();
  console.log(`ConnectCall Web Server running at http://localhost:${PORT}`);
});
