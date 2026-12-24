import InCallManager from 'react-native-incall-manager';
import {
  MediaStream,
  type MediaStreamTrack,
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
  mediaDevices,
} from 'react-native-webrtc';
import type { CallStatus, CallType, IceServerConfig } from '../types/models';
import {
  getLocalIceServers,
  realtimeHub,
  sendCallSignalServer,
  updateCallStatusServer,
} from './localServerService';

export interface WebRTCCallbacks {
  onLocalStream: (stream: MediaStream | null) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onCallStatusChange: (status: CallStatus) => void;
  onConnectionStateChange: (state: string) => void;
  onScreenSharingChange?: (sharing: boolean) => void;
  onError: (error: Error) => void;
}

interface QueuedSignal {
  callId: string;
  fromUid: string;
  signalType: 'offer' | 'answer' | 'ice';
  payload: any;
}

const MAX_ICE_RESTARTS = 3;

export class WebRTCService {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private pendingRemoteCandidates: RTCIceCandidate[] = [];
  private pendingSignals: QueuedSignal[] = [];
  private unsubRealtime: (() => void) | null = null;
  private activeCallId: string | null = null;
  private currentUid: string | null = null;
  private peerUid: string | null = null;
  private callType: CallType = 'audio';
  private isCaller = false;
  private currentStatus: CallStatus = 'ringing';
  private offerSentForCallId: string | null = null;
  private isCleaningUp = false;
  private hasRemoteDescription = false;
  private isScreenSharing = false;
  private iceRestarts = 0;
  private callbacks: WebRTCCallbacks | null = null;

  public async startOutgoingCall(params: {
    callId: string;
    currentUid: string;
    peerUid: string;
    callType: CallType;
    speakerDefault: boolean;
    initialStatus?: CallStatus;
    callbacks: WebRTCCallbacks;
  }): Promise<void> {
    this.resetInternalState();
    this.activeCallId = params.callId;
    this.currentUid = params.currentUid;
    this.peerUid = params.peerUid;
    this.callType = params.callType;
    this.isCaller = true;
    this.currentStatus = params.initialStatus ?? 'ringing';
    this.callbacks = params.callbacks;

    try {
      InCallManager.start({ media: params.callType });
      InCallManager.stopRingback();
      InCallManager.setKeepScreenOn(true);
      InCallManager.setForceSpeakerphoneOn(
        params.callType === 'video' ? params.speakerDefault : false,
      );

      this.subscribeSignals();
      if (this.isTerminalStatus(this.currentStatus)) {
        await this.cleanup();
        return;
      }
      const iceServers = getLocalIceServers();
      await this.setupLocalMedia(params.callType, params.callId);
      if (this.isCleaningUp || this.activeCallId !== params.callId) {
        return;
      }

      this.createPeerConnection(iceServers, params.callId);
      await this.flushPendingSignals();

      if (this.currentStatus === 'accepted') {
        await this.sendOfferIfNeeded();
      }
    } catch (err) {
      this.callbacks?.onError(err instanceof Error ? err : new Error('Failed to start call'));
      await this.cleanup();
    }
  }

  public async acceptIncomingCall(params: {
    callId: string;
    currentUid: string;
    peerUid: string;
    callType: CallType;
    speakerDefault: boolean;
    callbacks: WebRTCCallbacks;
  }): Promise<void> {
    this.resetInternalState();
    this.activeCallId = params.callId;
    this.currentUid = params.currentUid;
    this.peerUid = params.peerUid;
    this.callType = params.callType;
    this.isCaller = false;
    this.currentStatus = 'accepted';
    this.callbacks = params.callbacks;

    try {
      InCallManager.stopRingtone();
      InCallManager.start({ media: params.callType });
      InCallManager.setKeepScreenOn(true);
      InCallManager.setForceSpeakerphoneOn(
        params.callType === 'video' ? params.speakerDefault : false,
      );

      this.subscribeSignals();
      if (this.isTerminalStatus(this.currentStatus)) {
        await this.cleanup();
        return;
      }
      const iceServers = getLocalIceServers();
      await this.setupLocalMedia(params.callType, params.callId);
      if (this.isCleaningUp || this.activeCallId !== params.callId) {
        return;
      }

      this.createPeerConnection(iceServers, params.callId);

      // Notify server/caller only after our PeerConnection is ready to receive offer
      await updateCallStatusServer({
        callId: params.callId,
        uid: params.currentUid,
        status: 'accepted',
      });

      this.callbacks?.onCallStatusChange('accepted');
      await this.flushPendingSignals();
    } catch (err) {
      this.callbacks?.onError(err instanceof Error ? err : new Error('Failed to accept call'));
      await this.cleanup();
    }
  }

  private subscribeSignals(): void {
    this.unsubRealtime?.();
    const processEvent = async (event: string, data: any) => {
      if (this.isCleaningUp || !this.activeCallId) {
        return;
      }
      if (event === 'call_status' && data?.callId === this.activeCallId) {
        const nextStatus = data.status as CallStatus;
        this.currentStatus = nextStatus;
        this.callbacks?.onCallStatusChange(nextStatus);
        if (nextStatus === 'accepted') {
          InCallManager.stopRingback();
          await this.sendOfferIfNeeded();
        } else if (this.isTerminalStatus(nextStatus)) {
          await this.cleanup();
        }
      } else if (event === 'webrtc_signal' && data?.callId === this.activeCallId) {
        await this.handleIncomingSignal(data as QueuedSignal);
      }
    };

    this.unsubRealtime = realtimeHub.subscribe(processEvent);

    if (this.activeCallId) {
      const buffered = realtimeHub.consumeBufferedCallEvents(this.activeCallId);
      buffered.forEach(item => {
        if (item.event === 'call_status' && item.data?.status) {
          this.currentStatus = item.data.status as CallStatus;
          this.callbacks?.onCallStatusChange(this.currentStatus);
        } else if (item.event === 'webrtc_signal') {
          this.pendingSignals.push(item.data as QueuedSignal);
        }
      });
    }
  }

  private async sendOfferIfNeeded(): Promise<void> {
    if (
      !this.isCaller ||
      !this.pc ||
      !this.activeCallId ||
      !this.currentUid ||
      !this.peerUid ||
      this.offerSentForCallId === this.activeCallId
    ) {
      return;
    }
    if (this.currentStatus !== 'accepted' && this.currentStatus !== 'connected') {
      return;
    }

    this.offerSentForCallId = this.activeCallId;
    InCallManager.stopRingback();

    const offer = await this.pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: this.callType === 'video',
    });
    await this.pc.setLocalDescription(offer);

    await sendCallSignalServer({
      callId: this.activeCallId,
      fromUid: this.currentUid,
      toUid: this.peerUid,
      signalType: 'offer',
      payload: {
        type: offer.type,
        sdp: offer.sdp,
      },
    });
  }

  /** Finds a new network path, e.g. after switching from Wi-Fi to mobile data. */
  private async restartIce(): Promise<void> {
    // Only the caller sends offers, so both phones never negotiate at the same time
    if (!this.isCaller || !this.pc || !this.activeCallId || !this.currentUid || !this.peerUid) {
      return;
    }
    const offer = await this.pc.createOffer({ iceRestart: true });
    await this.pc.setLocalDescription(offer);
    await sendCallSignalServer({
      callId: this.activeCallId,
      fromUid: this.currentUid,
      toUid: this.peerUid,
      signalType: 'offer',
      payload: { type: offer.type, sdp: offer.sdp },
    });
  }

  private async flushPendingSignals(): Promise<void> {
    while (this.pendingSignals.length > 0 && this.pc && !this.isCleaningUp) {
      const next = this.pendingSignals.shift();
      if (next) {
        await this.handleIncomingSignal(next);
      }
    }
  }

  private async handleIncomingSignal(msg: QueuedSignal): Promise<void> {
    if (!this.pc) {
      this.pendingSignals.push(msg);
      return;
    }
    try {
      if (msg.signalType === 'offer') {
        await this.pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
        this.hasRemoteDescription = true;
        await this.flushPendingIceCandidates();

        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        if (this.activeCallId && this.currentUid && this.peerUid) {
          await sendCallSignalServer({
            callId: this.activeCallId,
            fromUid: this.currentUid,
            toUid: this.peerUid,
            signalType: 'answer',
            payload: {
              type: answer.type,
              sdp: answer.sdp,
            },
          });
        }
      } else if (msg.signalType === 'answer') {
        await this.pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
        this.hasRemoteDescription = true;
        await this.flushPendingIceCandidates();
      } else if (msg.signalType === 'ice' && msg.payload) {
        const candidate = new RTCIceCandidate(msg.payload);
        if (this.hasRemoteDescription) {
          await this.pc.addIceCandidate(candidate).catch(() => {});
        } else {
          this.pendingRemoteCandidates.push(candidate);
        }
      }
    } catch (err) {
      this.callbacks?.onError(
        err instanceof Error ? err : new Error('WebRTC signaling error'),
      );
    }
  }

  private async setupLocalMedia(callType: CallType, callId: string): Promise<void> {
    const stream = await mediaDevices.getUserMedia({
      audio: true,
      video:
        callType === 'video'
          ? {
              facingMode: 'user',
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30 },
            }
          : false,
    });

    // The call ended while the camera was opening: do not leave the camera on
    if (this.activeCallId !== callId) {
      stream.getTracks().forEach(track => track.stop());
      stream.release();
      return;
    }

    this.localStream = stream;
    this.callbacks?.onLocalStream(stream);
  }

  private createPeerConnection(iceServers: IceServerConfig[], callId: string): void {
    const pc = new RTCPeerConnection({
      iceServers,
      iceCandidatePoolSize: 10,
    });

    this.pc = pc;

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        if (this.localStream) {
          pc.addTrack(track, this.localStream);
        }
      });
    }

    (pc as unknown as {
      onicecandidate: ((event: { candidate: RTCIceCandidate | null }) => void) | null;
    }).onicecandidate = event => {
      if (
        event.candidate &&
        !this.isCleaningUp &&
        this.currentUid &&
        this.peerUid
      ) {
        sendCallSignalServer({
          callId,
          fromUid: this.currentUid,
          toUid: this.peerUid,
          signalType: 'ice',
          payload: {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid ?? null,
            sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
          },
        }).catch(() => {});
      }
    };

    (pc as unknown as {
      ontrack: ((event: { streams: MediaStream[]; track: MediaStreamTrack }) => void) | null;
    }).ontrack = event => {
      const baseStream = event.streams?.[0] ?? this.remoteStream;
      const trackMap = new Map<string, MediaStreamTrack>();
      if (baseStream) {
        baseStream.getTracks().forEach(t => trackMap.set(t.id, t));
      }
      if (event.track) {
        trackMap.set(event.track.id, event.track);
      }
      const nextStream = new MediaStream(Array.from(trackMap.values()));
      this.remoteStream = nextStream;
      this.callbacks?.onRemoteStream(nextStream);
    };

    const onConnUpdate = () => {
      const conn = pc.connectionState ?? 'new';
      const ice = pc.iceConnectionState ?? 'new';
      this.callbacks?.onConnectionStateChange(conn);

      if (conn === 'connected' || ice === 'connected' || ice === 'completed') {
        InCallManager.stopRingback();
        this.iceRestarts = 0;
        this.callbacks?.onCallStatusChange('connected');
        if (this.currentUid) {
          updateCallStatusServer({
            callId,
            uid: this.currentUid,
            status: 'connected',
          }).catch(() => {});
        }
      } else if (conn === 'failed') {
        if (this.iceRestarts < MAX_ICE_RESTARTS) {
          this.iceRestarts += 1;
          this.callbacks?.onError(new Error('Reconnecting...'));
          this.restartIce().catch(() => {});
        } else {
          this.callbacks?.onError(new Error('Could not connect. Check the internet connection.'));
        }
      }
    };

    (pc as unknown as { onconnectionstatechange: (() => void) | null }).onconnectionstatechange =
      onConnUpdate;
    (pc as unknown as { oniceconnectionstatechange: (() => void) | null }).oniceconnectionstatechange =
      onConnUpdate;
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (!this.pc || this.pendingRemoteCandidates.length === 0) {
      return;
    }
    const queue = [...this.pendingRemoteCandidates];
    this.pendingRemoteCandidates = [];
    for (const candidate of queue) {
      try {
        await this.pc.addIceCandidate(candidate);
      } catch {
        // Ignore late candidate
      }
    }
  }

  public async toggleScreenShare(): Promise<boolean> {
    if (this.callType !== 'video' || !this.pc) {
      return false;
    }

    if (this.isScreenSharing) {
      await this.stopScreenShare();
      return false;
    }

    const displayStream = await mediaDevices.getDisplayMedia({
      video: true,
    } as any);
    const screenTrack = displayStream.getVideoTracks()[0];
    if (!screenTrack) {
      return false;
    }

    this.screenStream = displayStream;
    this.isScreenSharing = true;

    const videoSender = this.pc
      .getSenders()
      .find(s => s.track && s.track.kind === 'video');
    if (videoSender) {
      await videoSender.replaceTrack(screenTrack);
    }

    this.callbacks?.onLocalStream(displayStream);
    this.callbacks?.onScreenSharingChange?.(true);

    (screenTrack as any).onended = () => {
      this.stopScreenShare().catch(() => {});
    };

    return true;
  }

  public async stopScreenShare(): Promise<void> {
    const finished = this.screenStream;
    this.screenStream = null;
    this.isScreenSharing = false;

    // Switch back to the camera first; only then is the screen track unused
    if (this.pc && this.localStream) {
      const camTrack = this.localStream.getVideoTracks()[0] ?? null;
      const videoSender = this.pc
        .getSenders()
        .find(s => s.track && s.track.kind === 'video');
      if (videoSender && camTrack) {
        await videoSender.replaceTrack(camTrack).catch(() => {});
      }
    }
    if (finished) {
      finished.getTracks().forEach(t => t.stop());
      finished.release();
    }

    if (this.localStream) {
      this.callbacks?.onLocalStream(this.localStream);
    }
    this.callbacks?.onScreenSharingChange?.(false);
  }

  public setMuted(muted: boolean): void {
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach(track => {
        track.enabled = !muted;
      });
    }
    InCallManager.setMicrophoneMute(muted);
  }

  public setSpeakerEnabled(enabled: boolean): void {
    InCallManager.setForceSpeakerphoneOn(enabled);
  }

  public setCameraEnabled(enabled: boolean): void {
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach(track => {
        track.enabled = enabled;
      });
    }
  }

  public switchCamera(): void {
    if (!this.localStream || this.isScreenSharing) {
      return;
    }
    this.localStream.getVideoTracks().forEach(track => {
      if (typeof track._switchCamera === 'function') {
        track._switchCamera();
      }
    });
  }

  /** Ends the call and returns whether the other side was told. */
  public async hangUp(terminalStatus: CallStatus = 'ended'): Promise<boolean> {
    const callId = this.activeCallId;
    const uid = this.currentUid;
    // Closes the call screen when the call ends without the End button (no answer, headset)
    if (callId) {
      this.callbacks?.onCallStatusChange(terminalStatus);
    }
    await this.cleanup();
    if (callId && uid) {
      await updateCallStatusServer({
        callId,
        uid,
        status: terminalStatus,
      }).catch(() => {});
      return true;
    }
    return false;
  }

  public async cleanup(): Promise<void> {
    if (this.isCleaningUp) {
      return;
    }
    this.isCleaningUp = true;

    try {
      this.unsubRealtime?.();
      this.unsubRealtime = null;

      if (this.screenStream) {
        this.screenStream.getTracks().forEach(track => track.stop());
        this.screenStream.release();
        this.screenStream = null;
      }

      if (this.localStream) {
        this.localStream.getTracks().forEach(track => track.stop());
        this.localStream.release();
        this.localStream = null;
      }

      if (this.remoteStream) {
        this.remoteStream.getTracks().forEach(track => track.stop());
        this.remoteStream = null;
      }

      if (this.pc) {
        this.pc.close();
        this.pc = null;
      }

      this.callbacks?.onLocalStream(null);
      this.callbacks?.onRemoteStream(null);
      this.callbacks?.onScreenSharingChange?.(false);

      InCallManager.stopRingback();
      InCallManager.stopRingtone();
      InCallManager.setKeepScreenOn(false);
      InCallManager.stop();
    } finally {
      this.activeCallId = null;
      this.currentUid = null;
      this.peerUid = null;
      this.offerSentForCallId = null;
      this.isScreenSharing = false;
      this.hasRemoteDescription = false;
      this.pendingRemoteCandidates = [];
      this.pendingSignals = [];
      this.isCleaningUp = false;
    }
  }

  private resetInternalState(): void {
    this.unsubRealtime?.();
    this.unsubRealtime = null;
    this.pendingRemoteCandidates = [];
    this.pendingSignals = [];
    this.offerSentForCallId = null;
    this.isScreenSharing = false;
    this.hasRemoteDescription = false;
    this.iceRestarts = 0;
    this.isCleaningUp = false;
  }

  private isTerminalStatus(status: CallStatus): boolean {
    return (
      status === 'rejected' ||
      status === 'busy' ||
      status === 'missed' ||
      status === 'ended' ||
      status === 'cancelled' ||
      status === 'failed'
    );
  }
}

export const webrtcService = new WebRTCService();
