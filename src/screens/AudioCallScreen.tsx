import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Avatar } from '../components/Avatar';
import { PulseRing } from '../components/PulseRing';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import { webrtcService } from '../services/webrtcService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { CallStatus } from '../types/models';
import type { RootStackParamList } from '../types/navigation';
import { formatDuration, formatPhoneForDisplay } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'AudioCall'>;

export const AudioCallScreen: React.FC<Props> = ({ route, navigation }) => {
  const { callId, peerUid, peerName, peerPhone, peerPhotoURL, isCaller } = route.params;
  const { profile } = useAuth();
  const { endActiveCall } = useCall();

  const [status, setStatus] = useState<CallStatus>(isCaller ? 'ringing' : 'accepted');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const currentUid = profile?.uid;
  const navRef = useRef(navigation);
  navRef.current = navigation;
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
      onLocalStream: () => {},
      onRemoteStream: () => {},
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
      onError: (err: Error) => {
        setErrorMessage(err.message);
      },
    };

    if (isCaller) {
      webrtcService.startOutgoingCall({
        callId,
        currentUid,
        peerUid,
        callType: 'audio',
        speakerDefault: false,
        callbacks,
      });
    } else {
      webrtcService.acceptIncomingCall({
        callId,
        currentUid,
        peerUid,
        callType: 'audio',
        speakerDefault: false,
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

  const handleToggleSpeaker = () => {
    const next = !isSpeakerOn;
    setIsSpeakerOn(next);
    webrtcService.setSpeakerEnabled(next);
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
      return 'Ringing...';
    }
    if (status === 'accepted') {
      return 'Connecting audio...';
    }
    if (status === 'connected') {
      return formatDuration(elapsedSeconds);
    }
    if (status === 'rejected') {
      return 'Call declined';
    }
    if (status === 'busy') {
      return 'User is busy';
    }
    if (status === 'missed') {
      return 'No answer';
    }
    return 'Call ended';
  })();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.callTag}>ConnectCall Audio</Text>
        <Text style={styles.timer}>
          {status === 'connected' ? formatDuration(elapsedSeconds) : statusText}
        </Text>
      </View>

      <View style={styles.center}>
        <PulseRing size={136} color={colors.primary} active={status === 'ringing'}>
          <Avatar name={peerName} photoURL={peerPhotoURL} size={132} />
        </PulseRing>
        <Text style={styles.peerName}>{peerName}</Text>
        <Text style={styles.peerPhone}>{formatPhoneForDisplay(peerPhone)}</Text>
      </View>

      <View style={styles.controlsBar}>
        <TouchableOpacity
          onPress={handleToggleMute}
          style={[styles.controlBtn, isMuted && styles.controlBtnActive]}>
          {isMuted ? (
            <MicOff size={24} color={colors.white} />
          ) : (
            <Mic size={24} color={colors.textPrimary} />
          )}
          <Text style={styles.controlLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleEndCall}
          style={[styles.controlBtn, styles.endBtn]}>
          <PhoneOff size={26} color={colors.white} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleToggleSpeaker}
          style={[styles.controlBtn, isSpeakerOn && styles.controlBtnActive]}>
          {isSpeakerOn ? (
            <Volume2 size={24} color={colors.white} />
          ) : (
            <VolumeX size={24} color={colors.textPrimary} />
          )}
          <Text style={styles.controlLabel}>Speaker</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'space-between',
    paddingVertical: spacing.xxl * 1.2,
    paddingHorizontal: spacing.xl,
  },
  header: {
    alignItems: 'center',
  },
  callTag: {
    ...typography.caption,
    color: colors.primaryLight,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  timer: {
    ...typography.h3,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  center: {
    alignItems: 'center',
  },
  peerName: {
    ...typography.h1,
    color: colors.textPrimary,
    marginTop: spacing.lg,
    textAlign: 'center',
  },
  peerPhone: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: 6,
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  controlBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlBtnActive: {
    backgroundColor: colors.primary,
  },
  endBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.danger,
  },
  controlLabel: {
    ...typography.small,
    color: colors.textPrimary,
    marginTop: 4,
  },
});
