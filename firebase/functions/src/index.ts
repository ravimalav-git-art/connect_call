import { randomUUID } from 'node:crypto';
import * as admin from 'firebase-admin';
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

admin.initializeApp();

const db = admin.firestore();
const fcm = admin.messaging();

type CallType = 'audio' | 'video';
type CallStatus =
  | 'ringing'
  | 'accepted'
  | 'connected'
  | 'rejected'
  | 'busy'
  | 'missed'
  | 'ended'
  | 'cancelled'
  | 'failed';

const TERMINAL_STATUSES = new Set<CallStatus>([
  'rejected',
  'busy',
  'missed',
  'ended',
  'cancelled',
  'failed',
]);

interface UserDoc {
  uid: string;
  phoneNumber: string;
  displayName: string;
  photoURL: string | null;
  activeCallId?: string | null;
}

interface CallDoc {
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
  createdAt: number;
  updatedAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  endedBy: string | null;
  historyRecorded?: boolean;
}

async function getFcmTokensForUser(uid: string): Promise<string[]> {
  const snap = await db.collection('users').doc(uid).collection('private').doc('messaging').get();
  if (!snap.exists) {
    return [];
  }
  const tokens = snap.data()?.fcmTokens;
  return Array.isArray(tokens) ? tokens.filter((t): t is string => typeof t === 'string' && t.length > 0) : [];
}

async function sendDataPushToUser(
  uid: string,
  data: Record<string, string>,
  ttlSeconds = 30,
): Promise<void> {
  const tokens = await getFcmTokensForUser(uid);
  if (tokens.length === 0) {
    return;
  }

  const response = await fcm.sendEachForMulticast({
    tokens,
    data,
    android: {
      priority: 'high',
      ttl: ttlSeconds * 1000,
    },
  });

  const invalidTokens: string[] = [];
  response.responses.forEach((res, idx) => {
    if (!res.success) {
      const code = res.error?.code;
      if (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token'
      ) {
        invalidTokens.push(tokens[idx]);
      }
    }
  });

  if (invalidTokens.length > 0) {
    await db
      .collection('users')
      .doc(uid)
      .collection('private')
      .doc('messaging')
      .set(
        {
          fcmTokens: admin.firestore.FieldValue.arrayRemove(...invalidTokens),
          updatedAt: Date.now(),
        },
        { merge: true },
      );
  }
}

async function finalizeCallRecords(callId: string, callData: CallDoc): Promise<void> {
  const callRef = db.collection('calls').doc(callId);

  const shouldRecord = await db.runTransaction(async tx => {
    const freshSnap = await tx.get(callRef);
    const fresh = freshSnap.data() as CallDoc | undefined;
    if (!fresh || fresh.historyRecorded) {
      return false;
    }

    const endedAt = fresh.endedAt ?? Date.now();
    const durationSeconds =
      fresh.answeredAt && endedAt > fresh.answeredAt
        ? Math.floor((endedAt - fresh.answeredAt) / 1000)
        : 0;

    const historyStatus =
      fresh.status === 'ended' && fresh.answeredAt ? 'completed' : fresh.status;

    const callerHistoryRef = db
      .collection('users')
      .doc(fresh.callerId)
      .collection('callHistory')
      .doc(callId);

    const calleeHistoryRef = db
      .collection('users')
      .doc(fresh.calleeId)
      .collection('callHistory')
      .doc(callId);

    tx.set(callerHistoryRef, {
      callId,
      peerUid: fresh.calleeId,
      peerName: fresh.calleeName,
      peerPhone: fresh.calleePhone,
      peerPhotoURL: fresh.calleePhotoURL,
      type: fresh.type,
      direction: 'outgoing',
      status: historyStatus,
      startedAt: fresh.createdAt,
      endedAt,
      durationSeconds,
    });

    tx.set(calleeHistoryRef, {
      callId,
      peerUid: fresh.callerId,
      peerName: fresh.callerName,
      peerPhone: fresh.callerPhone,
      peerPhotoURL: fresh.callerPhotoURL,
      type: fresh.type,
      direction: 'incoming',
      status: historyStatus,
      startedAt: fresh.createdAt,
      endedAt,
      durationSeconds,
    });

    tx.update(db.collection('users').doc(fresh.callerId), {
      activeCallId: null,
    });
    tx.update(db.collection('users').doc(fresh.calleeId), {
      activeCallId: null,
    });
    tx.update(callRef, {
      endedAt,
      historyRecorded: true,
    });

    return true;
  });

  if (shouldRecord) {
    // Notify callee to dismiss incoming notification if call was cancelled/missed
    if (callData.status === 'cancelled' || callData.status === 'missed') {
      await sendDataPushToUser(callData.calleeId, {
        type: 'CALL_CANCELLED',
        callId,
        status: callData.status,
      });
    }
  }
}

export const initiateCall = onCall(async request => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const callerId = request.auth.uid;
  const { calleeUid, calleePhone, callType } = (request.data ?? {}) as {
    calleeUid?: string;
    calleePhone?: string;
    callType?: CallType;
  };

  if (callType !== 'audio' && callType !== 'video') {
    throw new HttpsError('invalid-argument', 'callType must be audio or video.');
  }

  const callerSnap = await db.collection('users').doc(callerId).get();
  if (!callerSnap.exists) {
    throw new HttpsError('failed-precondition', 'Caller profile is not set up.');
  }
  const caller = callerSnap.data() as UserDoc;

  let calleeSnap: admin.firestore.DocumentSnapshot | null = null;
  if (calleeUid) {
    calleeSnap = await db.collection('users').doc(calleeUid).get();
  } else if (calleePhone) {
    const querySnap = await db
      .collection('users')
      .where('phoneNumber', '==', calleePhone.trim())
      .limit(1)
      .get();
    calleeSnap = querySnap.docs[0] ?? null;
  } else {
    throw new HttpsError('invalid-argument', 'calleeUid or calleePhone is required.');
  }

  if (!calleeSnap || !calleeSnap.exists) {
    throw new HttpsError('not-found', 'The requested user is not registered on ConnectCall.');
  }

  const callee = calleeSnap.data() as UserDoc;
  if (callee.uid === callerId) {
    throw new HttpsError('invalid-argument', 'You cannot call your own account.');
  }

  // Check if callee already has a live active call
  let isBusy = false;
  if (callee.activeCallId) {
    const existingCallSnap = await db.collection('calls').doc(callee.activeCallId).get();
    const existingCall = existingCallSnap.data() as CallDoc | undefined;
    if (
      existingCall &&
      !TERMINAL_STATUSES.has(existingCall.status) &&
      Date.now() - existingCall.updatedAt < 120_000
    ) {
      isBusy = true;
    }
  }

  const callId = randomUUID();
  const now = Date.now();
  const initialStatus: CallStatus = isBusy ? 'busy' : 'ringing';

  const callDoc: CallDoc = {
    callId,
    callerId: caller.uid,
    callerName: caller.displayName,
    callerPhone: caller.phoneNumber,
    callerPhotoURL: caller.photoURL ?? null,
    calleeId: callee.uid,
    calleeName: callee.displayName,
    calleePhone: callee.phoneNumber,
    calleePhotoURL: callee.photoURL ?? null,
    type: callType,
    status: initialStatus,
    createdAt: now,
    updatedAt: now,
    answeredAt: null,
    endedAt: isBusy ? now : null,
    endedBy: isBusy ? callee.uid : null,
    historyRecorded: false,
  };

  await db.collection('calls').doc(callId).set(callDoc);

  if (isBusy) {
    await finalizeCallRecords(callId, callDoc);
    return {
      callId,
      status: 'busy',
      callee: {
        uid: callee.uid,
        displayName: callee.displayName,
        phoneNumber: callee.phoneNumber,
        photoURL: callee.photoURL ?? null,
      },
    };
  }

  await Promise.all([
    db.collection('users').doc(caller.uid).update({ activeCallId: callId }),
    db.collection('users').doc(callee.uid).update({ activeCallId: callId }),
  ]);

  await sendDataPushToUser(callee.uid, {
    type: 'INCOMING_CALL',
    callId,
    callerId: caller.uid,
    callerName: caller.displayName,
    callerPhone: caller.phoneNumber,
    callerPhotoURL: caller.photoURL ?? '',
    callType,
    timestamp: String(now),
  });

  return {
    callId,
    status: 'ringing',
    callee: {
      uid: callee.uid,
      displayName: callee.displayName,
      phoneNumber: callee.phoneNumber,
      photoURL: callee.photoURL ?? null,
    },
  };
});

export const updateCallStatus = onCall(async request => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const uid = request.auth.uid;
  const { callId, status } = (request.data ?? {}) as {
    callId?: string;
    status?: CallStatus;
  };

  if (!callId || !status) {
    throw new HttpsError('invalid-argument', 'callId and status are required.');
  }

  const callRef = db.collection('calls').doc(callId);
  const callSnap = await callRef.get();
  if (!callSnap.exists) {
    throw new HttpsError('not-found', 'Call not found.');
  }

  const callData = callSnap.data() as CallDoc;
  if (callData.callerId !== uid && callData.calleeId !== uid) {
    throw new HttpsError('permission-denied', 'Not a participant in this call.');
  }

  const now = Date.now();
  const patch: Partial<CallDoc> = {
    status,
    updatedAt: now,
  };

  if (status === 'accepted' && !callData.answeredAt) {
    patch.answeredAt = now;
  }

  if (TERMINAL_STATUSES.has(status)) {
    patch.endedAt = now;
    patch.endedBy = uid;
  }

  await callRef.update(patch);

  if (TERMINAL_STATUSES.has(status)) {
    const merged: CallDoc = { ...callData, ...patch };
    await finalizeCallRecords(callId, merged);

    const otherUid = uid === callData.callerId ? callData.calleeId : callData.callerId;
    await sendDataPushToUser(otherUid, {
      type: 'CALL_ENDED',
      callId,
      status,
    });
  }

  return { ok: true, callId, status };
});

export const onCallDocumentUpdated = onDocumentUpdated('calls/{callId}', async event => {
  const after = event.data?.after.data() as CallDoc | undefined;
  if (!after) {
    return;
  }

  if (TERMINAL_STATUSES.has(after.status) && !after.historyRecorded) {
    await finalizeCallRecords(event.params.callId, after);
  }
});

export const getIceServers = onCall(async request => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const iceServers: Array<{
    urls: string | string[];
    username?: string;
    credential?: string;
  }> = [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ],
    },
  ];

  const turnUrl = process.env.TURN_SERVER_URL;
  const turnUsername = process.env.TURN_USERNAME;
  const turnCredential = process.env.TURN_CREDENTIAL;

  if (turnUrl && turnUsername && turnCredential) {
    iceServers.push({
      urls: turnUrl.split(',').map(u => u.trim()),
      username: turnUsername,
      credential: turnCredential,
    });
  }

  return { iceServers };
});
