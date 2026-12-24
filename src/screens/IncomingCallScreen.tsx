import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Phone, PhoneOff, Video } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import InCallManager from 'react-native-incall-manager';
import { Avatar } from '../components/Avatar';
import { PulseRing } from '../components/PulseRing';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import { realtimeHub } from '../services/localServerService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { CallStatus } from '../types/models';
import type { RootStackParamList } from '../types/navigation';
import { formatPhoneForDisplay } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'IncomingCall'>;

export const IncomingCallScreen: React.FC<Props> = ({ route, navigation }) => {
  const { payload } = route.params;
  const { settings } = useAuth();
  const { acceptIncomingCall, rejectIncomingCall } = useCall();

  useEffect(() => {
    if (settings.ringtoneEnabled) {
      InCallManager.startRingtone('_DEFAULT_', [0, 500, 500], 'playback', 45);
    }

    const unsub = realtimeHub.subscribe((event, data) => {
      if (event === 'call_status' && data?.callId === payload.callId) {
        const status = data.status as CallStatus;
        if (
          status === 'rejected' ||
          status === 'busy' ||
          status === 'missed' ||
          status === 'ended' ||
          status === 'cancelled' ||
          status === 'failed'
        ) {
          InCallManager.stopRingtone();
          if (navigation.isFocused() && navigation.canGoBack()) {
            navigation.goBack();
          }
        }
      }
    });

    return () => {
      InCallManager.stopRingtone();
      unsub();
    };
  }, [payload.callId, settings.ringtoneEnabled, navigation]);

  // Like WhatsApp: Back never hides a ringing call; it must be accepted or declined
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const handleAccept = async () => {
    InCallManager.stopRingtone();
    await acceptIncomingCall(payload);
  };

  const handleReject = async () => {
    InCallManager.stopRingtone();
    await rejectIncomingCall(payload);
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBadge}>
        {payload.callType === 'video' ? (
          <Video size={16} color={colors.primaryLight} />
        ) : (
          <Phone size={16} color={colors.primaryLight} />
        )}
        <Text style={styles.badgeText}>
          {payload.callType === 'video'
            ? 'Incoming ConnectCall Video'
            : 'Incoming ConnectCall Audio'}
        </Text>
      </View>

      <View style={styles.center}>
        <PulseRing size={136} color={colors.primaryLight} active>
          <Avatar
            name={payload.callerName}
            photoURL={payload.callerPhotoURL}
            size={130}
          />
        </PulseRing>
        <Text style={styles.callerName}>{payload.callerName}</Text>
        <Text style={styles.callerPhone}>
          {formatPhoneForDisplay(payload.callerPhone)}
        </Text>
      </View>

      <View style={styles.actions}>
        <View style={styles.actionGroup}>
          <TouchableOpacity
            onPress={handleReject}
            activeOpacity={0.85}
            style={[styles.circleBtn, styles.rejectBtn]}>
            <PhoneOff size={28} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.actionLabel}>Decline</Text>
        </View>

        <View style={styles.actionGroup}>
          <TouchableOpacity
            onPress={handleAccept}
            activeOpacity={0.85}
            style={[styles.circleBtn, styles.acceptBtn]}>
            {payload.callType === 'video' ? (
              <Video size={28} color={colors.white} />
            ) : (
              <Phone size={28} color={colors.white} />
            )}
          </TouchableOpacity>
          <Text style={styles.actionLabel}>Accept</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'space-between',
    paddingVertical: spacing.xxl * 1.4,
    paddingHorizontal: spacing.xl,
  },
  topBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(0, 168, 132, 0.3)',
  },
  badgeText: {
    ...typography.caption,
    color: colors.primaryLight,
    fontWeight: '600',
  },
  center: {
    alignItems: 'center',
  },
  callerName: {
    ...typography.h1,
    color: colors.textPrimary,
    marginTop: spacing.lg,
    textAlign: 'center',
  },
  callerPhone: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: 6,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: spacing.lg,
  },
  actionGroup: {
    alignItems: 'center',
    gap: 10,
  },
  circleBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  rejectBtn: {
    backgroundColor: colors.danger,
  },
  acceptBtn: {
    backgroundColor: colors.primaryLight,
  },
  actionLabel: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
});
