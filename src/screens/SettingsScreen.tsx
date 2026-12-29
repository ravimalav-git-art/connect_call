import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Download,
  LogOut,
  Phone,
  Server,
  Shield,
  Volume2,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  NativeModules,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { useAppUpdate } from '../context/UpdateContext';
import { DEFAULT_SERVER_URL, isCloudMode } from '../services/localServerService';
import { openAppPermissionSettings } from '../services/permissionsService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';
import { formatPhoneForDisplay } from '../utils/phone';

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    profile,
    settings,
    serverUrl,
    updateServerUrl,
    updateSettings,
    logout,
  } = useAuth();
  const { versionName, checking, checkForUpdate } = useAppUpdate();
  const [urlDraft, setUrlDraft] = useState(serverUrl);

  const handleSaveServer = async () => {
    const clean = await updateServerUrl(urlDraft);
    setUrlDraft(clean);
    Alert.alert('Server Updated', `Connected to ${clean}`);
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of NEXORA?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          navigation.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
      </View>

      {profile && (
        <TouchableOpacity
          onPress={() => navigation.navigate('UserProfile', { uid: profile.uid })}
          style={styles.profileCard}>
          <Avatar
            name={profile.displayName}
            photoURL={profile.photoURL}
            size={60}
            isOnline={profile.isOnline}
            showStatusDot
          />
          <View style={styles.profileMeta}>
            <Text style={styles.profileName}>{profile.displayName}</Text>
            <Text style={styles.profilePhone}>
              {formatPhoneForDisplay(profile.phoneNumber)}
            </Text>
            <Text style={styles.profileUid} numberOfLines={1}>
              ID: {profile.uid}
            </Text>
          </View>
          <ChevronRight size={20} color={colors.textSecondary} />
        </TouchableOpacity>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Connection ({isCloudMode(urlDraft) ? 'Global Cloud' : 'Custom Server'})
        </Text>
        <View style={styles.serverRow}>
          <Server size={18} color={colors.primaryLight} />
          <TextInput
            value={urlDraft}
            onChangeText={setUrlDraft}
            placeholder="cloud://global"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.serverInput}
          />
          <TouchableOpacity onPress={handleSaveServer} style={styles.saveBtn}>
            <Text style={styles.saveText}>Save</Text>
          </TouchableOpacity>
        </View>
        {!isCloudMode(urlDraft) && (
          <TouchableOpacity
            onPress={async () => {
              const clean = await updateServerUrl(DEFAULT_SERVER_URL);
              setUrlDraft(clean);
              Alert.alert('Global Cloud Enabled', 'App now works anywhere without any PC server.');
            }}
            style={styles.cloudResetBtn}>
            <Text style={styles.cloudResetText}>Use Global Cloud (Recommended)</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Calling & Audio</Text>

        <View style={styles.row}>
          <Volume2 size={20} color={colors.primaryLight} />
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Speaker Default for Video</Text>
            <Text style={styles.rowSub}>Route video calls to loudspeaker automatically</Text>
          </View>
          <Switch
            value={settings.speakerByDefaultVideo}
            onValueChange={val => updateSettings({ speakerByDefaultVideo: val })}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.white}
          />
        </View>

        <View style={styles.row}>
          <Phone size={20} color={colors.primaryLight} />
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Android Telecom Integration</Text>
            <Text style={styles.rowSub}>Use CallKeep for native lockscreen/Bluetooth audio</Text>
          </View>
          <Switch
            value={settings.nativeCallUiEnabled}
            onValueChange={val => updateSettings({ nativeCallUiEnabled: val })}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.white}
          />
        </View>

        <View style={styles.row}>
          <Bell size={20} color={colors.primaryLight} />
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Incoming Ringtone</Text>
            <Text style={styles.rowSub}>Play ringtone on incoming call alerts</Text>
          </View>
          <Switch
            value={settings.ringtoneEnabled}
            onValueChange={val => updateSettings({ ringtoneEnabled: val })}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.white}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Privacy & Permissions</Text>

        <View style={styles.row}>
          <Shield size={20} color={colors.primaryLight} />
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Share Online Status</Text>
            <Text style={styles.rowSub}>Show when you are active on NEXORA</Text>
          </View>
          <Switch
            value={settings.showOnlineStatus}
            onValueChange={val => updateSettings({ showOnlineStatus: val })}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.white}
          />
        </View>

        <TouchableOpacity onPress={openAppPermissionSettings} style={styles.row}>
          <Shield size={20} color={colors.textSecondary} />
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Android System Permissions</Text>
            <Text style={styles.rowSub}>Camera, Microphone, Notifications, Battery</Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>

        {Platform.OS === 'android' && (
          <TouchableOpacity
            onPress={async () => {
              const mod = NativeModules.CallBridgeModule;
              const fullScreenOk = await mod?.canUseFullScreenIntent?.().catch(() => true);
              if (!fullScreenOk) {
                mod?.openFullScreenIntentSettings?.();
                return;
              }
              mod?.requestIgnoreBatteryOptimizations?.();
            }}
            style={styles.row}>
            <Bell size={20} color={colors.primaryLight} />
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>Background & Lockscreen Call Wake</Text>
              <Text style={styles.rowSub}>Allow calls to ring full-screen even when app is closed</Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <TouchableOpacity onPress={checkForUpdate} disabled={checking} style={styles.row}>
          <Download size={20} color={colors.primaryLight} />
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>
              {checking ? 'Checking for Update…' : 'Check for Update'}
            </Text>
            <Text style={styles.rowSub}>Installed version: {versionName ?? 'unknown'}</Text>
          </View>
          <ChevronRight size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
        <LogOut size={18} color={colors.danger} />
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.xxl,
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
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    margin: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  profileMeta: {
    flex: 1,
    marginLeft: spacing.md,
  },
  profileName: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  profilePhone: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  profileUid: {
    ...typography.small,
    color: colors.textMuted,
    marginTop: 2,
  },
  section: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    ...typography.small,
    color: colors.primaryLight,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  serverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  serverInput: {
    flex: 1,
    height: 40,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    color: colors.textPrimary,
    fontSize: 13,
    borderWidth: 1,
    borderColor: colors.border,
  },
  saveBtn: {
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  cloudResetBtn: {
    marginTop: spacing.sm,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: 'rgba(0, 200, 150, 0.35)',
    alignItems: 'center',
  },
  cloudResetText: {
    ...typography.small,
    color: colors.primaryLight,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    gap: spacing.md,
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  rowSub: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: 2,
  },
  logoutBtn: {
    marginHorizontal: spacing.lg,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.dangerMuted,
    borderWidth: 1,
    borderColor: 'rgba(234, 0, 56, 0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: {
    color: colors.danger,
    fontSize: 16,
    fontWeight: '700',
  },
});
