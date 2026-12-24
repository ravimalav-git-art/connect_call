import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MessageSquare, Search } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Avatar } from '../components/Avatar';
import { UserCard } from '../components/UserCard';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import {
  fetchChatsServer,
  fetchOnlineUsersServer,
  realtimeHub,
} from '../services/localServerService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { ChatThread, UserProfile } from '../types/models';
import type { RootStackParamList } from '../types/navigation';

export const ChatsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile } = useAuth();
  const { startCall } = useCall();
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [directory, setDirectory] = useState<UserProfile[]>([]);

  const refresh = useCallback(async () => {
    if (!profile) {
      return;
    }
    try {
      const [c, d] = await Promise.all([
        fetchChatsServer(profile.uid),
        fetchOnlineUsersServer(profile.uid),
      ]);
      setChats(c);
      setDirectory(d);
    } catch {
      // Ignore transient network errors
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    if (!profile) {
      return;
    }
    return realtimeHub.subscribe(event => {
      if (
        event === 'chat_message' ||
        event === 'messages_read' ||
        event === 'presence'
      ) {
        refresh();
      }
    });
  }, [profile, refresh]);

  const openPeerChat = (peer: UserProfile) => {
    navigation.navigate('Chat', {
      peer: {
        uid: peer.uid,
        displayName: peer.displayName,
        phoneNumber: peer.phoneNumber,
        photoURL: peer.photoURL,
        isOnline: peer.isOnline,
        lastSeen: peer.lastSeen,
      },
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Messages</Text>
          <Text style={styles.subtitle}>Encrypted live chats & quick calls</Text>
        </View>
        <TouchableOpacity
          onPress={() => navigation.navigate('SearchUsers')}
          style={styles.searchBtn}>
          <Search size={18} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={chats}
        keyExtractor={item => item.chatKey}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const timeStr = new Date(item.lastMessage.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          const prefix = item.lastMessage.fromUid === profile?.uid ? 'You: ' : '';
          return (
            <TouchableOpacity
              onPress={() => openPeerChat(item.peer)}
              activeOpacity={0.82}
              style={styles.threadCard}>
              <Avatar
                name={item.peer.displayName}
                photoURL={item.peer.photoURL}
                size={48}
                isOnline={item.peer.isOnline}
                showStatusDot
              />
              <View style={styles.threadBody}>
                <View style={styles.threadTop}>
                  <Text style={styles.threadName} numberOfLines={1}>
                    {item.peer.displayName}
                  </Text>
                  <Text style={styles.threadTime}>{timeStr}</Text>
                </View>
                <View style={styles.threadBottom}>
                  <Text style={styles.threadMsg} numberOfLines={1}>
                    {prefix}
                    {item.lastMessage.text}
                  </Text>
                  {item.unreadCount > 0 && (
                    <View style={styles.unreadPill}>
                      <Text style={styles.unreadText}>{item.unreadCount}</Text>
                    </View>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <MessageSquare size={34} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Chats Yet</Text>
            <Text style={styles.emptySub}>
              Tap any active user below to send messages & emojis in real time.
            </Text>
          </View>
        }
        ListFooterComponent={
          directory.length > 0 ? (
            <View style={styles.dirSection}>
              <Text style={styles.dirTitle}>Active ConnectCall Users</Text>
              {directory.map(u => (
                <UserCard
                  key={u.uid}
                  name={u.displayName}
                  phoneNumber={u.phoneNumber}
                  photoURL={u.photoURL}
                  isOnline={u.isOnline}
                  lastSeen={u.lastSeen}
                  onChat={() => openPeerChat(u)}
                  onAudioCall={() =>
                    startCall({
                      calleeUid: u.uid,
                      peerName: u.displayName,
                      peerPhone: u.phoneNumber,
                      peerPhotoURL: u.photoURL,
                      callType: 'audio',
                    })
                  }
                  onVideoCall={() =>
                    startCall({
                      calleeUid: u.uid,
                      peerName: u.displayName,
                      peerPhone: u.phoneNumber,
                      peerPhotoURL: u.photoURL,
                      callType: 'video',
                    })
                  }
                />
              ))}
            </View>
          ) : undefined
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  searchBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  threadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  threadBody: {
    flex: 1,
    marginLeft: spacing.md,
  },
  threadTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  threadName: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '600',
    flex: 1,
    marginRight: spacing.sm,
  },
  threadTime: {
    ...typography.small,
    color: colors.textMuted,
  },
  threadBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  threadMsg: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
    marginRight: spacing.sm,
  },
  unreadPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  emptySub: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  dirSection: {
    marginTop: spacing.md,
  },
  dirTitle: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '700',
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
});
