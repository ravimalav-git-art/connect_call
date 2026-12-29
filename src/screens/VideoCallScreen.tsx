import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaStream, RTCView } from 'react-native-webrtc';
import { Avatar } from '../components/Avatar';
import { DraggablePip } from '../components/DraggablePip';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import { webrtcService } from '../services/webrtcService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { CallStatus } from '../types/models';
import type { RootStackParamList } from '../types/navigation';
import { formatDuration } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'VideoCall'>;

export const VideoCallScreen: React.FC<Props> = ({ route, navigation }) => {
  const { callId, peerUid, peerName, peerPhotoURL, isCaller } = route.params;
  const { profile, settings } = useAuth();
  const { endActiveCall } = useCall();
  const insets = useSafeAreaInsets();

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteStreamRev, setRemoteStreamRev] = useState(0);
  const [status, setStatus] = useState<CallStatus>(isCaller ? 'ringing' : 'accepted');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [fitContain, setFitContain] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(settings.speakerByDefaultVideo);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentUid = profile?.uid;
  const navRef = useRef(navigation);
  navRef.current = navigation;
  const speakerDefaultRef = useRef(settings.speakerByDefaultVideo);
  speakerDefaultRef.current = settings.speakerByDefaultVideo;

  const hasConnectedRef = useRef(false);
  const exitedRef = useRef(false);

  const isConnected = status === 'accepted' || status === 'connected';
  if (isConnected) {
    hasConnectedRef.current = true;
  }

  useEffect(() => {
    if (!currentUid) {
      return;
    }

    const callbacks = {
      onLocalStream: (stream: MediaStream | null) => setLocalStream(stream),
      onRemoteStream: (stream: MediaStream | null) => {
        setRemoteStream(stream);
        setRemoteStreamRev(r => r + 1);
      },
      onCallStatusChange: (nextStatus: CallStatus) => {
        setStatus(nextStatus);
        if (nextStatus === 'connected') {
          setErrorMessage(null);
        }
        if (
          nextStatus === 'rejected' ||
          nextStatus === 'busy' ||
          nextStatus === 'missed' ||
          nextStatus === 'ended' ||
          nextStatus === 'cancelled' ||
          nextStatus === 'failed'
        ) {
          if (!exitedRef.current) {
            exitedRef.current = true;
            setTimeout(() => {
              if (navRef.current.canGoBack()) {
                navRef.current.goBack();
              }
            }, 650);
          }
        }
      },
      onConnectionStateChange: () => {},
      onScreenSharingChange: (sharing: boolean) => setIsScreenSharing(sharing),
      onError: (err: Error) => setErrorMessage(err.message),
    };

    if (isCaller) {
      webrtcService.startOutgoingCall({
        callId,
        currentUid,
        peerUid,
        callType: 'video',
        speakerDefault: speakerDefaultRef.current,
        callbacks,
      });
    } else {
      webrtcService.acceptIncomingCall({
        callId,
        currentUid,
        peerUid,
        callType: 'video',
        speakerDefault: speakerDefaultRef.current,
        callbacks,
      });
    }

    return () => {
      webrtcService.cleanup();
    };
  }, [callId, peerUid, currentUid, isCaller]);

  useEffect(() => {
    if (!isConnected) {
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isConnected]);

  // Like WhatsApp: Back never drops the call, only the red button does
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    webrtcService.setMuted(next);
  };

  const handleToggleCamera = () => {
    const nextOff = !isCameraOff;
    setIsCameraOff(nextOff);
    webrtcService.setCameraEnabled(!nextOff);
  };

  const handleSwitchCamera = () => {
    webrtcService.switchCamera();
    setIsFrontCamera(prev => !prev);
  };

  const handleToggleSpeaker = () => {
    const next = !isSpeakerOn;
    setIsSpeakerOn(next);
    webrtcService.setSpeakerEnabled(next);
  };

  const handleToggleScreenShare = async () => {
    try {
      await webrtcService.toggleScreenShare();
    } catch (err) {
      Alert.alert(
        'Screen Share',
        err instanceof Error ? err.message : 'Unable to start screen sharing.',
      );
    }
  };

  const handleEndCall = async () => {
    if (exitedRef.current) {
      return;
    }
    exitedRef.current = true;
    const terminalStatus: CallStatus =
      isCaller && !hasConnectedRef.current ? 'cancelled' : 'ended';
    await endActiveCall(terminalStatus);
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  const statusText = (() => {
    if (errorMessage) {
      return errorMessage;
    }
    if (status === 'ringing') {
      return 'Calling...';
    }
    if (status === 'accepted') {
      return 'Connecting video...';
    }
    if (status === 'connected') {
      return formatDuration(elapsedSeconds);
    }
    if (status === 'rejected') {
      return 'Declined';
    }
    if (status === 'busy') {
      return 'Busy';
    }
    if (status === 'missed') {
      return 'No answer';
    }
    return 'Ended';
  })();

  const remoteHasVideo = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);
  const showSelfPreviewCard = !remoteHasVideo && !isCameraOff && !isScreenSharing && Boolean(localStream);

  return (
    <View style={styles.container}>
      {/* Top Overlay Header */}
      <View style={[styles.topOverlay, { paddingTop: Math.max(spacing.md, insets.top + spacing.xs) }]}>
        <View style={styles.peerPill}>
          <Text style={styles.peerPillName}>{peerName}</Text>
          <Text style={styles.peerPillTime}>
            {isScreenSharing
              ? 'Sharing Screen'
              : status === 'connected'
                ? formatDuration(elapsedSeconds)
                : statusText}
          </Text>
        </View>
      </View>

      {/* Video Stage sits cleanly between header and controls so SurfaceView never covers buttons */}
      <View style={styles.videoStage}>
        {remoteHasVideo && remoteStream ? (
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setFitContain(prev => !prev)}
            style={styles.remoteVideo}>
            <RTCView
              key={`remote-${remoteStreamRev}`}
              streamURL={remoteStream.toURL()}
              style={styles.remoteVideo}
              objectFit={fitContain ? 'contain' : 'cover'}
              zOrder={1}
            />
          </TouchableOpacity>
        ) : (
          <View style={styles.remotePlaceholder}>
            {showSelfPreviewCard && localStream ? (
              <View style={styles.selfPreviewCard}>
                <RTCView
                  key={`local-wait-${localStream.toURL()}`}
                  streamURL={localStream.toURL()}
                  style={styles.remoteVideo}
                  objectFit="cover"
                  mirror={isFrontCamera}
                  zOrder={1}
                />
              </View>
            ) : (
              <Avatar name={peerName} photoURL={peerPhotoURL} size={120} />
            )}
            <Text style={styles.placeholderName}>{peerName}</Text>
            <Text style={styles.placeholderStatus}>{statusText}</Text>
          </View>
        )}

        {/* Draggable Picture-in-Picture Local Camera once remote video is active */}
        {localStream && remoteHasVideo && (!isCameraOff || isScreenSharing) && (
          <DraggablePip>
            <RTCView
              key={`pip-${localStream.toURL()}`}
              streamURL={localStream.toURL()}
              style={styles.pipVideo}
              objectFit={isScreenSharing ? 'contain' : 'cover'}
              mirror={isFrontCamera && !isScreenSharing}
              zOrder={2}
            />
          </DraggablePip>
        )}
      </View>

      {/* Bottom Video Controls */}
      <View style={[styles.bottomBar, { marginBottom: Math.max(spacing.md, insets.bottom + spacing.xs) }]}>
        <TouchableOpacity
          onPress={handleSwitchCamera}
          style={styles.ctrlBtn}
          accessibilityLabel="Switch camera">
          <RefreshCw size={20} color={colors.white} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleToggleCamera}
          style={[styles.ctrlBtn, isCameraOff && styles.ctrlActive]}
          accessibilityLabel="Toggle camera">
          {isCameraOff ? (
            <VideoOff size={20} color={colors.white} />
          ) : (
            <Video size={20} color={colors.white} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleToggleScreenShare}
          style={[styles.ctrlBtn, isScreenSharing && styles.ctrlActive]}
          accessibilityLabel="Share screen">
          <MonitorUp size={20} color={colors.white} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleToggleMute}
          style={[styles.ctrlBtn, isMuted && styles.ctrlActive]}
          accessibilityLabel="Toggle microphone">
          {isMuted ? (
            <MicOff size={20} color={colors.white} />
          ) : (
            <Mic size={20} color={colors.white} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleToggleSpeaker}
          style={[styles.ctrlBtn, isSpeakerOn && styles.ctrlActive]}
          accessibilityLabel="Toggle speaker">
          {isSpeakerOn ? (
            <Volume2 size={20} color={colors.white} />
          ) : (
            <VolumeX size={20} color={colors.white} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleEndCall}
          style={[styles.ctrlBtn, styles.endBtn]}
          accessibilityLabel="End call">
          <PhoneOff size={22} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  videoStage: {
    flex: 1,
    marginHorizontal: spacing.sm,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.black,
  },
  remoteVideo: {
    ...StyleSheet.absoluteFill,
  },
  remotePlaceholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  selfPreviewCard: {
    width: 210,
    height: 290,
    borderRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.primaryGlow,
    backgroundColor: colors.surface,
  },
  placeholderName: {
    ...typography.h1,
    color: colors.textPrimary,
    marginTop: spacing.lg,
  },
  placeholderStatus: {
    ...typography.body,
    color: colors.primaryLight,
    marginTop: spacing.xs,
  },
  topOverlay: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    alignItems: 'center',
  },
  peerPill: {
    backgroundColor: 'rgba(11, 20, 26, 0.85)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  peerPillName: {
    ...typography.bodyMedium,
    color: colors.white,
    fontWeight: '700',
  },
  peerPillTime: {
    ...typography.small,
    color: colors.primaryLight,
    marginTop: 2,
  },
  pipVideo: {
    width: '100%',
    height: '100%',
  },
  bottomBar: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(17, 27, 33, 0.94)',
    borderRadius: radius.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  ctrlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlActive: {
    backgroundColor: colors.primary,
  },
  endBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.danger,
  },
});
