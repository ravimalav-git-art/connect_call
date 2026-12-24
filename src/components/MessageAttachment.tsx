import { Download, FileText, MapPin, UserRound } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  downloadAttachment,
  openAttachment,
  type TransferStatus,
  watchAttachment,
} from '../services/attachmentService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { ChatMessage } from '../types/models';

interface MessageAttachmentProps {
  msg: ChatMessage;
  isMe: boolean;
  onContactPress: (name: string, phone: string) => void;
}

const IMAGE_WIDTH = 220;

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const MessageAttachment: React.FC<MessageAttachmentProps> = props => {
  const { msg, isMe, onContactPress } = props;
  const a = msg.attachment;
  const hasFile = a?.kind === 'image' || a?.kind === 'file';
  const [status, setStatus] = useState<TransferStatus | null>(null);

  useEffect(() => (hasFile ? watchAttachment(msg, setStatus) : undefined), [msg, hasFile]);

  // Photos load by themselves, files only when tapped
  const autoLoad = a?.kind === 'image' && !isMe && status?.state === 'missing';
  useEffect(() => {
    if (autoLoad) {
      downloadAttachment(msg);
    }
  }, [autoLoad, msg]);

  if (!a) {
    return null;
  }

  if (a.kind === 'contact') {
    return (
      <TouchableOpacity onPress={() => onContactPress(a.name, a.phone)} style={styles.row}>
        <View style={styles.icon}>
          <UserRound size={20} color={colors.white} />
        </View>
        <View style={styles.meta}>
          <Text style={styles.name}>{a.name}</Text>
          <Text style={styles.sub}>{a.phone}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  if (a.kind === 'location') {
    const point = `${Number(a.latitude)},${Number(a.longitude)}`;
    return (
      <TouchableOpacity
        onPress={() =>
          Linking.openURL(`geo:${point}?q=${point}`).catch(() =>
            Linking.openURL(`https://maps.google.com/?q=${point}`).catch(() => {}),
          )
        }
        style={styles.row}>
        <View style={[styles.icon, styles.locationIcon]}>
          <MapPin size={20} color={colors.white} />
        </View>
        <View style={styles.meta}>
          <Text style={styles.name}>Location</Text>
          <Text style={styles.sub}>Tap to open in Maps</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const handlePress = () => {
    if (status?.state === 'ready') {
      openAttachment(msg).catch(() =>
        Alert.alert('Cannot Open', 'No app on this phone can open this file.'),
      );
    } else if (!isMe && status?.state !== 'downloading') {
      downloadAttachment(msg);
    }
  };
  const statusText = {
    ready: formatSize(a.size),
    downloading: `Downloading ${status?.progress ?? 0}%`,
    failed: 'Sender is offline. Tap to retry.',
    missing: isMe ? 'File removed' : `${formatSize(a.size)} • Tap to download`,
  }[status?.state ?? 'missing'];

  if (a.kind === 'image') {
    const ratio = a.width && a.height ? a.height / a.width : 0.75;
    const size = { width: IMAGE_WIDTH, height: IMAGE_WIDTH * Math.min(1.4, Math.max(0.5, ratio)) };
    return (
      <TouchableOpacity onPress={handlePress} activeOpacity={0.9} style={[styles.image, size]}>
        {status?.path ? (
          <Image source={{ uri: `file://${status.path}` }} style={size} resizeMode="cover" />
        ) : (
          <>
            {status?.state === 'downloading' && <ActivityIndicator color={colors.white} />}
            {status && <Text style={styles.sub}>{statusText}</Text>}
          </>
        )}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity onPress={handlePress} style={styles.row}>
      <View style={styles.icon}>
        {status?.state === 'ready' ? (
          <FileText size={20} color={colors.white} />
        ) : (
          <Download size={20} color={colors.white} />
        )}
      </View>
      <View style={styles.meta}>
        <Text style={styles.name} numberOfLines={2}>
          {a.name}
        </Text>
        <Text style={styles.sub}>{statusText}</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    width: IMAGE_WIDTH,
    paddingVertical: spacing.xs,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationIcon: {
    backgroundColor: colors.danger,
  },
  meta: {
    flex: 1,
  },
  name: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  sub: {
    ...typography.caption,
    color: 'rgba(233,237,239,0.7)',
  },
  image: {
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: 'rgba(6, 11, 16, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
