import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Server, ShieldCheck } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AnimatedBrandIcon } from '../components/AnimatedBrandIcon';
import { ENV } from '../config/env';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_SERVER_URL, isCloudMode } from '../services/localServerService';
import { otpErrorMessage, sendOtp } from '../services/otpService';
import { requestInitialAppPermissions } from '../services/permissionsService';
import { getAppInfo } from '../services/updateService';
import { requestLocationPermission } from '../services/weatherService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';
import { isValidE164Phone, normalizePhoneNumber } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export const LoginScreen: React.FC<Props> = ({ navigation }) => {
  const { serverUrl, updateServerUrl, loginLocal } = useAuth();
  const [countryCode, setCountryCode] = useState(ENV.defaultCountryCode);
  const [phoneInput, setPhoneInput] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [serverInput, setServerInput] = useState(serverUrl);
  const [showServerBox, setShowServerBox] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testLogin, setTestLogin] = useState(false);

  useEffect(() => {
    getAppInfo()
      .then(app => setTestLogin(app?.testLogin === true))
      .catch(() => {});
  }, []);

  const handleContinue = async () => {
    const raw = phoneInput.trim().startsWith('+')
      ? phoneInput.trim()
      : `${countryCode.trim()}${phoneInput.trim()}`;
    const normalized = normalizePhoneNumber(raw, countryCode);

    if (!isValidE164Phone(normalized)) {
      Alert.alert(
        'Invalid Phone Number',
        'Please enter a valid mobile number with country code (e.g., +91 9876543210).',
      );
      return;
    }

    setLoading(true);
    try {
      await updateServerUrl(serverInput);
      if (testLogin) {
        await loginLocal(normalized, displayName.trim() || undefined);
        await requestInitialAppPermissions();
        await requestLocationPermission().catch(() => false);
        navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
        return;
      }
      await sendOtp(normalized);
      navigation.navigate('OtpVerification', {
        phoneNumber: normalized,
        displayName: displayName.trim() || undefined,
      });
    } catch (err) {
      Alert.alert(testLogin ? 'Login Failed' : 'Could Not Send OTP', otpErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding">
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled">
        <Animated.View entering={FadeInDown.duration(450)} style={styles.header}>
          <View style={styles.brandWrap}>
            <AnimatedBrandIcon size={84} />
          </View>
          <Text style={styles.title}>NEXORA</Text>
          <Text style={styles.subtitle}>
            Sign in with any mobile number for HD audio, video, screen share & real-time chat.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(450)} style={styles.card}>
          <Text style={styles.label}>Mobile Number</Text>
          <View style={styles.phoneRow}>
            <TextInput
              value={countryCode}
              onChangeText={setCountryCode}
              style={styles.countryInput}
              keyboardType="phone-pad"
              placeholder="+91"
              placeholderTextColor={colors.textMuted}
              maxLength={5}
            />
            <TextInput
              value={phoneInput}
              onChangeText={setPhoneInput}
              style={styles.phoneInput}
              keyboardType="phone-pad"
              placeholder="98765 43210"
              placeholderTextColor={colors.textMuted}
              maxLength={15}
            />
          </View>

          <Text style={[styles.label, styles.nameLabel]}>Display Name</Text>
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            style={styles.nameInput}
            placeholder="Your Name"
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            onSubmitEditing={handleContinue}
          />

          <TouchableOpacity
            onPress={() => setShowServerBox(prev => !prev)}
            style={styles.serverToggle}>
            <Server size={14} color={colors.primaryLight} />
            <Text style={styles.serverToggleText}>
              {isCloudMode(serverInput)
                ? 'Network: Global Cloud (Works Anywhere)'
                : `Server: ${serverInput}`}{' '}
              {showServerBox ? '▲' : '▼'}
            </Text>
          </TouchableOpacity>

          {showServerBox && (
            <View style={styles.serverBox}>
              <TextInput
                value={serverInput}
                onChangeText={setServerInput}
                style={styles.serverInput}
                placeholder="cloud://global"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={styles.presetRow}>
                <TouchableOpacity
                  onPress={() => setServerInput(DEFAULT_SERVER_URL)}
                  style={styles.presetBtn}>
                  <Text style={styles.presetText}>Global Cloud (No PC)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setServerInput('http://192.168.0.104:3456')}
                  style={styles.presetBtn}>
                  <Text style={styles.presetText}>Custom LAN Server</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity
            onPress={handleContinue}
            disabled={loading}
            activeOpacity={0.85}
            style={[styles.button, loading && styles.buttonDisabled]}>
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.buttonText}>{testLogin ? 'Continue' : 'Send OTP'}</Text>
            )}
          </TouchableOpacity>
        </Animated.View>

        <View style={styles.footer}>
          <ShieldCheck size={16} color={colors.primary} />
          <Text style={styles.footerText}>
            Real-time WebRTC Audio, Video, Screen Share & Chat
          </Text>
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
    justifyContent: 'center',
    padding: spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  brandWrap: {
    marginBottom: spacing.md,
  },
  title: {
    ...typography.bigHeading,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.description,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
    maxWidth: 310,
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
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  nameLabel: {
    marginTop: spacing.md,
  },
  phoneRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  countryInput: {
    width: 76,
    height: 52,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  phoneInput: {
    flex: 1,
    height: 52,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    fontSize: 16,
    paddingHorizontal: spacing.md,
  },
  nameInput: {
    height: 50,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    fontSize: 15,
    paddingHorizontal: spacing.md,
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.md,
  },
  serverToggleText: {
    ...typography.small,
    color: colors.textSecondary,
  },
  serverBox: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  serverInput: {
    height: 44,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    fontSize: 13,
    paddingHorizontal: spacing.md,
  },
  presetRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  presetText: {
    ...typography.small,
    color: colors.primaryLight,
  },
  button: {
    marginTop: spacing.lg,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: spacing.xl,
  },
  footerText: {
    ...typography.small,
    color: colors.textSecondary,
  },
});
