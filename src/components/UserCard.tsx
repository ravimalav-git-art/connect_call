import { MessageSquare, Phone, UserPlus, Video } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme/theme';
import { formatLastSeen, formatPhoneForDisplay } from '../utils/phone';
import { Avatar } from './Avatar';

interface UserCardProps {
  name: string;
  phoneNumber: string;
  photoURL?: string | null;
  isOnline?: boolean;
  lastSeen?: number;
  subtitle?: string;
  onPress?: () => void;
  onChat?: () => void;
  onAudioCall?: () => void;
  onVideoCall?: () => void;
  onAddContact?: () => void;
  isAdded?: boolean;
}

export const UserCard: React.FC<UserCardProps> = ({
  name,
  phoneNumber,
  photoURL,
  isOnline = false,
  lastSeen = 0,
  subtitle,
  onPress,
  onChat,
  onAudioCall,
  onVideoCall,
  onAddContact,
  isAdded = false,
}) => {
  const statusText = subtitle ?? (isOnline ? 'Online' : formatLastSeen(lastSeen));

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      disabled={!onPress}
      style={styles.card}>
      <Avatar
        name={name}
        photoURL={photoURL}
        size={50}
        isOnline={isOnline}
        showStatusDot
      />
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.phone} numberOfLines={1}>
          {formatPhoneForDisplay(phoneNumber)}
        </Text>
        <Text
          style={[styles.status, isOnline && styles.statusOnline]}
          numberOfLines={1}>
          {statusText}
        </Text>
      </View>

      <View style={styles.actions}>
        {onAddContact && !isAdded && (
          <TouchableOpacity
            onPress={onAddContact}
            style={[styles.iconBtn, styles.addBtn]}
            accessibilityLabel="Add to contacts">
            <UserPlus size={18} color={colors.primaryLight} />
          </TouchableOpacity>
        )}
        {onChat && (
          <TouchableOpacity
            onPress={onChat}
            style={[styles.iconBtn, styles.chatBtn]}
            accessibilityLabel="Chat">
            <MessageSquare size={17} color={colors.textPrimary} />
          </TouchableOpacity>
        )}
        {onAudioCall && (
          <TouchableOpacity
            onPress={onAudioCall}
            style={styles.iconBtn}
            accessibilityLabel="Audio call">
            <Phone size={18} color={colors.primary} />
          </TouchableOpacity>
        )}
        {onVideoCall && (
          <TouchableOpacity
            onPress={onVideoCall}
            style={styles.iconBtn}
            accessibilityLabel="Video call">
            <Video size={18} color={colors.primaryLight} />
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  info: {
    flex: 1,
    marginLeft: spacing.md,
    marginRight: spacing.sm,
  },
  name: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  phone: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 1,
  },
  status: {
    ...typography.small,
    color: colors.textMuted,
    marginTop: 2,
  },
  statusOnline: {
    color: colors.online,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBtn: {
    backgroundColor: colors.surfaceElevated,
  },
  addBtn: {
    backgroundColor: 'rgba(37, 211, 102, 0.14)',
  },
});
