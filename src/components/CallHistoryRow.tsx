import {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  PhoneMissed,
  Video,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { CallHistoryItem } from '../types/models';
import { formatDuration } from '../utils/phone';
import { Avatar } from './Avatar';

interface CallHistoryRowProps {
  item: CallHistoryItem;
  onPress: () => void;
  onCallBack: () => void;
  onLongPress?: () => void;
}

export const CallHistoryRow: React.FC<CallHistoryRowProps> = ({
  item,
  onPress,
  onCallBack,
  onLongPress,
}) => {
  const isMissedOrRejected =
    item.status === 'missed' || item.status === 'rejected' || item.status === 'busy';

  const statusLabel = (() => {
    if (item.status === 'completed') {
      return `${item.direction === 'incoming' ? 'Incoming' : 'Outgoing'} • ${formatDuration(
        item.durationSeconds,
      )}`;
    }
    if (item.status === 'missed') {
      return 'Missed call';
    }
    if (item.status === 'rejected') {
      return 'Declined';
    }
    if (item.status === 'busy') {
      return 'Line busy';
    }
    if (item.status === 'cancelled') {
      return 'Cancelled';
    }
    return 'Failed';
  })();

  const formattedTime = new Date(item.startedAt).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.row}>
      <Avatar name={item.peerName} photoURL={item.peerPhotoURL} size={48} />

      <View style={styles.content}>
        <Text
          style={[styles.name, isMissedOrRejected && styles.missedName]}
          numberOfLines={1}>
          {item.peerName}
        </Text>
        <View style={styles.metaRow}>
          {isMissedOrRejected ? (
            <PhoneMissed size={14} color={colors.danger} />
          ) : item.direction === 'incoming' ? (
            <ArrowDownLeft size={14} color={colors.primaryLight} />
          ) : (
            <ArrowUpRight size={14} color={colors.primary} />
          )}
          <Text style={styles.metaText} numberOfLines={1}>
            {statusLabel} • {formattedTime}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        onPress={onCallBack}
        style={styles.callBtn}
        accessibilityLabel={`Call ${item.peerName}`}>
        {item.type === 'video' ? (
          <Video size={20} color={colors.primaryLight} />
        ) : (
          <Phone size={20} color={colors.primary} />
        )}
      </TouchableOpacity>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  content: {
    flex: 1,
    marginLeft: spacing.md,
    marginRight: spacing.sm,
  },
  name: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  missedName: {
    color: colors.danger,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  callBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
