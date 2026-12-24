import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Search, Star, UserPlus } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { UserCard } from '../components/UserCard';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import {
  type ContactExtraDetails,
  loadAllContactDetails,
} from '../services/contactDetailsService';
import {
  fetchContactsServer,
  realtimeHub,
  removeContactServer,
} from '../services/localServerService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { Contact } from '../types/models';
import type { RootStackParamList } from '../types/navigation';

export const ContactsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile } = useAuth();
  const { startCall } = useCall();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [detailsMap, setDetailsMap] = useState<Record<string, ContactExtraDetails>>({});
  const [filter, setFilter] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const refresh = useCallback(async () => {
    if (!profile) {
      return;
    }
    try {
      const [list, meta] = await Promise.all([
        fetchContactsServer(profile.uid),
        loadAllContactDetails(),
      ]);
      setContacts(list);
      setDetailsMap(meta);
    } catch {
      // Ignore transient errors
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
      if (event === 'presence') {
        refresh();
      }
    });
  }, [profile, refresh]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return contacts
      .filter(c => {
        if (onlyFavorites && !detailsMap[c.uid]?.isFavorite) {
          return false;
        }
        if (!q) {
          return true;
        }
        const meta = detailsMap[c.uid];
        return (
          c.displayName.toLowerCase().includes(q) ||
          c.phoneNumber.toLowerCase().includes(q) ||
          (meta?.company || '').toLowerCase().includes(q) ||
          (meta?.jobTitle || '').toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          Number(Boolean(detailsMap[b.uid]?.isFavorite)) -
          Number(Boolean(detailsMap[a.uid]?.isFavorite)),
      );
  }, [contacts, detailsMap, filter, onlyFavorites]);

  const handleLongPress = (contact: Contact) => {
    if (!profile) {
      return;
    }
    Alert.alert(
      'Remove Contact',
      `Remove ${contact.displayName} from your contacts?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeContactServer(profile.uid, contact.uid);
            refresh();
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Contacts</Text>
          <Text style={styles.subtitle}>{contacts.length} saved contacts</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setOnlyFavorites(prev => !prev)}
            style={[styles.favBtn, onlyFavorites && styles.favBtnActive]}>
            <Star
              size={18}
              color={onlyFavorites ? colors.accentAmber : colors.textSecondary}
              fill={onlyFavorites ? colors.accentAmber : 'none'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('SearchUsers')}
            style={styles.addBtn}>
            <UserPlus size={20} color={colors.white} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <Search size={18} color={colors.textMuted} />
        <TextInput
          value={filter}
          onChangeText={setFilter}
          placeholder="Search name, phone, company, or role..."
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.uid}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const meta = detailsMap[item.uid];
          const subtitle = [meta?.jobTitle, meta?.company].filter(Boolean).join(' • ') || undefined;
          return (
            <TouchableOpacity activeOpacity={1} onLongPress={() => handleLongPress(item)}>
              <UserCard
                name={meta?.isFavorite ? `★ ${item.displayName}` : item.displayName}
                phoneNumber={item.phoneNumber}
                photoURL={item.photoURL}
                isOnline={item.isOnline}
                lastSeen={item.lastSeen}
                subtitle={subtitle}
                onPress={() => navigation.navigate('UserProfile', { uid: item.uid })}
                onChat={() =>
                  navigation.navigate('Chat', {
                    peer: {
                      uid: item.uid,
                      displayName: item.displayName,
                      phoneNumber: item.phoneNumber,
                      photoURL: item.photoURL,
                      isOnline: item.isOnline,
                      lastSeen: item.lastSeen,
                    },
                  })
                }
                onAudioCall={() =>
                  startCall({
                    calleeUid: item.uid,
                    peerName: item.displayName,
                    peerPhone: item.phoneNumber,
                    peerPhotoURL: item.photoURL,
                    callType: 'audio',
                  })
                }
                onVideoCall={() =>
                  startCall({
                    calleeUid: item.uid,
                    peerName: item.displayName,
                    peerPhone: item.phoneNumber,
                    peerPhotoURL: item.photoURL,
                    callType: 'video',
                  })
                }
              />
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {contacts.length === 0
                ? 'Your contact list is empty. Tap + to search registered users and view full contact details.'
                : 'No contacts match your filter.'}
            </Text>
          </View>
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
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  favBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favBtnActive: {
    backgroundColor: colors.accentAmberMuted,
    borderColor: colors.accentAmber,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    margin: spacing.lg,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 46,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
  },
  list: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  empty: {
    padding: spacing.xxl,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});
