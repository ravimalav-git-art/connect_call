import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Paperclip, Phone, Send, Smile, Video } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type AttachmentChoice, AttachmentMenu } from '../components/AttachmentMenu';
import { Avatar } from '../components/Avatar';
import { MessageAttachment } from '../components/MessageAttachment';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import {
  attachmentText,
  getMyLocation,
  newMessageId,
  pickContact,
  pickDocument,
  pickPhoto,
} from '../services/attachmentService';
import {
  fetchChatMessagesServer,
  markChatReadServer,
  realtimeHub,
  searchUsersServer,
  sendChatMessageServer,
  sendTypingServer,
} from '../services/localServerService';
import { requestLocationPermission } from '../services/weatherService';
import { colors, spacing, typography } from '../theme/theme';
import type { ChatAttachment, ChatMessage } from '../types/models';
import type { RootStackParamList } from '../types/navigation';
import { formatLastSeen, normalizePhoneNumber } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

const EMOJI_LIST = [
  '😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎',
  '🥳', '🤔', '😭', '😡', '👍', '👌', '🙏', '👏',
  '🙌', '❤️', '🔥', '💯', '🎉', '✨', '📞', '📹',
];

export const ChatScreen: React.FC<Props> = ({ route, navigation }) => {
  const { peer: initialPeer } = route.params;
  const { profile } = useAuth();
  const { startCall } = useCall();

  const [peer, setPeer] = useState(initialPeer);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const insets = useSafeAreaInsets();
  const [isPeerTyping, setIsPeerTyping] = useState(false);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef(0);

  const loadMessages = useCallback(async () => {
    if (!profile) {
      return;
    }
    try {
      const res = await fetchChatMessagesServer(profile.uid, initialPeer.uid);
      if (res.peer) {
        setPeer(res.peer);
      }
      setMessages(res.messages || []);
    } catch {
      // Ignore transient error
    }
  }, [profile, initialPeer.uid]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!profile) {
      return;
    }
    return realtimeHub.subscribe((event, data) => {
      if (event === 'chat_message' && data?.id) {
        const msg = data as ChatMessage;
        const belongs =
          (msg.fromUid === initialPeer.uid && msg.toUid === profile.uid) ||
          (msg.fromUid === profile.uid && msg.toUid === initialPeer.uid);
        if (belongs) {
          setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.toUid === profile.uid) {
            markChatReadServer(profile.uid, initialPeer.uid);
          }
        }
      } else if ((event === 'chat_typing' || event === 'typing') && data?.fromUid === initialPeer.uid) {
        if (typingTimerRef.current) {
          clearTimeout(typingTimerRef.current);
          typingTimerRef.current = null;
        }
        setIsPeerTyping(Boolean(data.isTyping));
        if (data.isTyping) {
          typingTimerRef.current = setTimeout(() => setIsPeerTyping(false), 2800);
        }
      } else if (
        event === 'messages_read' &&
        (data?.byUid ?? data?.readerUid) === initialPeer.uid
      ) {
        setMessages(prev =>
          prev.map(m =>
            m.fromUid === profile.uid && !m.readAt ? { ...m, readAt: data.readAt ?? Date.now() } : m,
          ),
        );
      } else if (event === 'presence' && data?.uid === initialPeer.uid) {
        setPeer(prev => ({
          ...prev,
          isOnline: Boolean(data.isOnline),
          lastSeen: data.lastSeen ?? prev.lastSeen,
        }));
      }
    });
  }, [profile, initialPeer.uid]);

  const handleChangeText = (text: string) => {
    setDraft(text);
    if (profile && Date.now() - lastTypingSentRef.current > 1500) {
      lastTypingSentRef.current = Date.now();
      sendTypingServer({ fromUid: profile.uid, toUid: peer.uid, isTyping: true });
    }
  };

  const handleSend = async () => {
    if (!profile) {
      return;
    }
    const clean = draft.trim();
    if (!clean) {
      return;
    }
    setDraft('');
    setShowEmoji(false);
    try {
      await sendChatMessageServer({
        fromUid: profile.uid,
        toUid: peer.uid,
        text: clean,
      });
      sendTypingServer({ fromUid: profile.uid, toUid: peer.uid, isTyping: false });
    } catch {
      setDraft(clean);
    }
  };

  const pickAttachment = async (
    choice: AttachmentChoice,
    id: string,
  ): Promise<ChatAttachment | null> => {
    switch (choice) {
      case 'camera':
      case 'gallery':
        return pickPhoto(id, choice);
      case 'document':
        return pickDocument(id);
      case 'contact':
        return pickContact();
      case 'location':
        if (!(await requestLocationPermission())) {
          throw new Error('Location permission is needed to share your location.');
        }
        return getMyLocation();
    }
  };

  const sendAttachment = async (choice: AttachmentChoice) => {
    if (!profile) {
      return;
    }
    const id = newMessageId();
    try {
      const attachment = await pickAttachment(choice, id);
      if (attachment) {
        await sendChatMessageServer({
          id,
          fromUid: profile.uid,
          toUid: peer.uid,
          text: attachmentText(attachment),
          attachment,
        });
      }
    } catch (err) {
      Alert.alert('Not Sent', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleChooseAttachment = (choice: AttachmentChoice) => {
    setShowAttach(false);
    if (choice === 'location') {
      Alert.alert('Share Location', `Send your current location to ${peer.displayName}?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send', onPress: () => sendAttachment(choice) },
      ]);
    } else {
      sendAttachment(choice);
    }
  };

  const handleContactPress = (name: string, phone: string) => {
    Alert.alert(name, phone, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Phone Dialer', onPress: () => Linking.openURL(`tel:${phone}`).catch(() => {}) },
      {
        text: 'Chat Here',
        onPress: async () => {
          const found = await searchUsersServer(normalizePhoneNumber(phone), profile?.uid ?? '');
          if (found[0]) {
            navigation.push('Chat', { peer: { ...found[0], displayName: name } });
          } else {
            Alert.alert('Not Found', 'This number cannot be reached on ConnectCall.');
          }
        },
      },
    ]);
  };

  const subStatus = isPeerTyping
    ? 'typing...'
    : peer.isOnline
      ? 'Online'
      : formatLastSeen(peer.lastSeen ?? 0);

  return (
    // The app draws edge to edge, so Android does not shrink the screen for the keyboard
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={21} color={colors.textPrimary} />
        </TouchableOpacity>
        <Avatar
          name={peer.displayName}
          photoURL={peer.photoURL}
          size={38}
          isOnline={peer.isOnline}
          showStatusDot
        />
        <View style={styles.headerMeta}>
          <Text style={styles.headerName} numberOfLines={1}>
            {peer.displayName}
          </Text>
          <Text style={[styles.headerSub, isPeerTyping && styles.headerTyping]}>
            {subStatus}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() =>
            startCall({
              calleeUid: peer.uid,
              peerName: peer.displayName,
              peerPhone: peer.phoneNumber,
              peerPhotoURL: peer.photoURL,
              callType: 'audio',
            })
          }
          style={styles.headerAction}>
          <Phone size={18} color={colors.primaryLight} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() =>
            startCall({
              calleeUid: peer.uid,
              peerName: peer.displayName,
              peerPhone: peer.phoneNumber,
              peerPhotoURL: peer.photoURL,
              callType: 'video',
            })
          }
          style={styles.headerAction}>
          <Video size={18} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.msgList}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const isMe = item.fromUid === profile?.uid;
          const timeStr = new Date(item.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });
          return (
            <View style={[styles.msgRow, isMe ? styles.msgRowMe : styles.msgRowPeer]}>
              <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubblePeer]}>
                {item.attachment ? (
                  <MessageAttachment
                    msg={item}
                    isMe={isMe}
                    onContactPress={handleContactPress}
                  />
                ) : (
                  <Text style={styles.bubbleText}>{item.text}</Text>
                )}
                <View style={styles.metaRow}>
                  <Text style={styles.timeText}>{timeStr}</Text>
                  {isMe && (
                    <Text style={[styles.tickText, item.readAt ? styles.tickRead : null]}>
                      {item.readAt ? '✓✓' : '✓'}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>
              Say hi to {peer.displayName}! Messages sync in real time.
            </Text>
          </View>
        }
      />

      {showEmoji && (
        <View style={styles.emojiBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {EMOJI_LIST.map(em => (
              <TouchableOpacity
                key={em}
                onPress={() => handleChangeText(`${draft}${em}`)}
                style={styles.emojiBtn}>
                <Text style={styles.emojiChar}>{em}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {showAttach && <AttachmentMenu onChoose={handleChooseAttachment} />}

      <View style={[styles.composer, { paddingBottom: spacing.sm + insets.bottom }]}>
        <View style={styles.inputWrap}>
          <TouchableOpacity
            onPress={() => {
              setShowAttach(false);
              setShowEmoji(prev => !prev);
            }}
            style={styles.smileBtn}>
            <Smile
              size={21}
              color={showEmoji ? colors.primaryLight : colors.textSecondary}
            />
          </TouchableOpacity>
          <TextInput
            value={draft}
            onChangeText={handleChangeText}
            placeholder="Message"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            returnKeyType="send"
            onSubmitEditing={handleSend}
          />
          <TouchableOpacity
            onPress={() => {
              Keyboard.dismiss();
              setShowEmoji(false);
              setShowAttach(prev => !prev);
            }}
            style={styles.attachBtn}
            accessibilityLabel="Attach">
            <Paperclip size={20} color={showAttach ? colors.primaryLight : colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={handleSend} style={styles.sendBtn}>
          <Send size={19} color={colors.white} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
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
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flex: 1,
    marginLeft: 2,
  },
  headerName: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  headerSub: {
    ...typography.small,
    color: colors.textSecondary,
  },
  headerTyping: {
    color: colors.primaryLight,
    fontWeight: '600',
  },
  headerAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgList: {
    padding: spacing.md,
    flexGrow: 1,
  },
  msgRow: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  msgRowMe: {
    justifyContent: 'flex-end',
  },
  msgRowPeer: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '78%',
    minWidth: 74,
    paddingHorizontal: 11,
    paddingTop: 7,
    paddingBottom: 5,
    borderRadius: 13,
  },
  bubbleMe: {
    backgroundColor: '#005C4B',
    borderTopRightRadius: 4,
  },
  bubblePeer: {
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 4,
  },
  bubbleText: {
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  timeText: {
    fontSize: 10,
    color: 'rgba(233,237,239,0.65)',
  },
  tickText: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(233,237,239,0.65)',
  },
  tickRead: {
    color: '#53BDEB',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  emojiBar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 8,
    paddingHorizontal: spacing.sm,
  },
  emojiBtn: {
    width: 40,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiChar: {
    fontSize: 22,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
  },
  attachBtn: {
    padding: 6,
  },
  smileBtn: {
    marginRight: 6,
  },
  input: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
