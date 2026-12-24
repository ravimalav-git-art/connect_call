import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Search } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
  addContactServer,
  fetchContactsServer,
  searchUsersServer,
} from '../services/localServerService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { UserProfile } from '../types/models';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'SearchUsers'>;

export const SearchUsersScreen: React.FC<Props> = ({ navigation }) => {
  const { profile } = useAuth();
  const { startCall } = useCall();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserProfile[]>([]);
  const [contactIds, setContactIds] = useState<Set<string>>(new Set());
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!profile) {
      return;
    }
    fetchContactsServer(profile.uid)
      .then(list => setContactIds(new Set(list.map(c => c.uid))))
      .catch(() => {});
  }, [profile]);

  const handleSearch = async () => {
    if (!profile || !query.trim()) {
      return;
    }

    setSearching(true);
    setHasSearched(true);
    try {
      const found = await searchUsersServer(query, profile.uid);
      setResults(found);
    } catch (err) {
      Alert.alert(
        'Search Error',
        err instanceof Error ? err.message : 'Unable to search users.',
      );
    } finally {
      setSearching(false);
    }
  };

  const handleAddContact = async (target: UserProfile) => {
    if (!profile) {
      return;
    }
    try {
      await addContactServer(profile.uid, target.uid);
      setContactIds(prev => new Set([...prev, target.uid]));
      Alert.alert('Added', `${target.displayName} was added to your contacts.`);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Failed to add contact.',
      );
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Search by Mobile Number</Text>
      </View>

      <View style={styles.searchBar}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Enter mobile number or name"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          returnKeyType="search"
          onSubmitEditing={handleSearch}
          autoFocus
        />
        <TouchableOpacity onPress={handleSearch} style={styles.searchBtn}>
          {searching ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <Search size={18} color={colors.white} />
          )}
        </TouchableOpacity>
      </View>

      <FlatList
        data={results}
        keyExtractor={item => item.uid}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <UserCard
            name={item.displayName}
            phoneNumber={item.phoneNumber}
            photoURL={item.photoURL}
            isOnline={item.isOnline}
            lastSeen={item.lastSeen}
            isAdded={contactIds.has(item.uid)}
            onPress={() => navigation.navigate('UserProfile', { uid: item.uid })}
            onAddContact={() => handleAddContact(item)}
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
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {hasSearched
                ? 'No user matched that query. Enter a full mobile number (e.g. +91 9876543210) to call or message directly.'
                : 'Enter any mobile number or name to find contacts, chat, or place a call.'}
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
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  searchBar: {
    flexDirection: 'row',
    margin: spacing.lg,
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    height: 48,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  empty: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});
