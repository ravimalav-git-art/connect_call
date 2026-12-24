import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Camera, Check } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { requestInitialAppPermissions } from '../services/permissionsService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';
import { formatPhoneForDisplay } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'ProfileSetup'>;

export const ProfileSetupScreen: React.FC<Props> = ({ route, navigation }) => {
  const { phoneNumber, isEditing } = route.params;
  const { firebaseUser, profile, updateLocalProfile } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [about, setAbout] = useState(profile?.about ?? 'Available on ConnectCall');
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewUri = localAvatarUri ?? profile?.photoURL ?? null;

  const handlePickPhoto = async () => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      quality: 0.8,
      maxWidth: 640,
      maxHeight: 640,
    });

    if (result.didCancel) {
      return;
    }
    const asset = result.assets?.[0];
    if (asset?.uri) {
      setLocalAvatarUri(asset.uri);
    }
  };

  const handleSave = async () => {
    if (!firebaseUser) {
      Alert.alert('Session Error', 'Please sign in again.');
      navigation.replace('Login');
      return;
    }

    const trimmedName = displayName.trim();
    if (trimmedName.length < 2) {
      Alert.alert('Name Required', 'Please enter your name (at least 2 characters).');
      return;
    }

    setSaving(true);
    try {
      await updateLocalProfile(trimmedName, about);
      await requestInitialAppPermissions();

      if (isEditing && navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
      }
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to save profile right now.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>
          {isEditing ? 'Edit Your Profile' : 'Set Up Your Profile'}
        </Text>
        <Text style={styles.subtitle}>
          People you call on ConnectCall will see your name and profile photo.
        </Text>

        <TouchableOpacity onPress={handlePickPhoto} style={styles.avatarContainer}>
          <Avatar name={displayName || 'CC'} photoURL={previewUri} size={112} />
          <View style={styles.cameraBadge}>
            <Camera size={18} color={colors.white} />
          </View>
        </TouchableOpacity>

        <View style={styles.card}>
          <Text style={styles.label}>Phone Number</Text>
          <View style={styles.readOnlyBox}>
            <Text style={styles.readOnlyText}>
              {formatPhoneForDisplay(firebaseUser?.phoneNumber ?? phoneNumber)}
            </Text>
          </View>

          <Text style={styles.label}>Display Name</Text>
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="e.g. Aarav Sharma"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={50}
          />

          <Text style={styles.label}>About</Text>
          <TextInput
            value={about}
            onChangeText={setAbout}
            placeholder="Available on ConnectCall"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            maxLength={80}
          />

          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            style={[styles.saveBtn, saving && styles.disabled]}>
            {saving ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Check size={18} color={colors.white} />
                <Text style={styles.saveText}>
                  {isEditing ? 'Save Changes' : 'Complete Setup'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flexGrow: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  avatarContainer: {
    alignSelf: 'center',
    marginBottom: spacing.xl,
    position: 'relative',
  },
  cameraBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    ...typography.caption,
    color: colors.primaryLight,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: spacing.md,
  },
  readOnlyBox: {
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceCard,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  readOnlyText: {
    ...typography.bodyMedium,
    color: colors.textSecondary,
  },
  input: {
    height: 50,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  saveBtn: {
    marginTop: spacing.xl,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabled: {
    opacity: 0.7,
  },
  saveText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
