import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowLeft, PhoneCall } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CallHistoryRow } from '../components/CallHistoryRow';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import {
  deleteCallHistoryServer,
  fetchCallHistoryServer,
  realtimeHub,
} from '../services/localServerService';
import { colors, spacing, typography } from '../theme/theme';
import type { CallHistoryItem } from '../types/models';
import type { RootStackParamList } from '../types/navigation';

export const RecentCallsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { profile } = useAuth();
  const { startCall } = useCall();
  const [history, setHistory] = useState<CallHistoryItem[]>([]);

  const refresh = useCallback(async () => {
    if (!profile) {
      return;
    }
    try {
      const items = await fetchCallHistoryServer(profile.uid);
      setHistory(items);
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
      if (event === 'history_updated') {
        refresh();
      }
    });
  }, [profile, refresh]);

  const handleDelete = (item: CallHistoryItem) => {
    if (!profile) {
      return;
    }
    Alert.alert('Delete Entry', `Remove call log with ${item.peerName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteCallHistoryServer(profile.uid, item.callId);
          refresh();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <ArrowLeft size={20} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.title}>Recent Calls</Text>
        </View>
        <Text style={styles.count}>{history.length} calls</Text>
      </View>

      <FlatList
        data={history}
        keyExtractor={item => item.callId}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <CallHistoryRow
            item={item}
            onPress={() => navigation.navigate('UserProfile', { uid: item.peerUid })}
            onLongPress={() => handleDelete(item)}
            onCallBack={() =>
              startCall({
                calleeUid: item.peerUid,
                peerName: item.peerName,
                peerPhone: item.peerPhone,
                peerPhotoURL: item.peerPhotoURL,
                callType: item.type,
              })
            }
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <PhoneCall size={40} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Recent Calls</Text>
            <Text style={styles.emptySub}>
              Your incoming, outgoing, and missed audio/video calls appear here.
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  count: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  list: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  empty: {
    alignItems: 'center',
    padding: spacing.xxl,
    marginTop: spacing.xl,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  emptySub: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: 19,
  },
});
