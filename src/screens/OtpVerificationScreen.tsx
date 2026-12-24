import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, KeyRound } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { onPhoneVerified, otpErrorMessage, sendOtp, verifyOtp } from '../services/otpService';
import { requestInitialAppPermissions } from '../services/permissionsService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';
import { formatPhoneForDisplay } from '../utils/phone';

// Firebase does not send another SMS to the same number before this
const RESEND_SECONDS = 60;

type Props = NativeStackScreenProps<RootStackParamList, 'OtpVerification'>;

export const OtpVerificationScreen: React.FC<Props> = ({ route, navigation }) => {
  const { phoneNumber, displayName } = route.params;
  const { loginLocal } = useAuth();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(RESEND_SECONDS);
  const [verified, setVerified] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (resendSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setResendSeconds(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const completeLogin = useCallback(
    async (otp: string) => {
      // Auto-verification and the button can both trigger this; only one may run
      if (busyRef.current) {
        return;
      }
      busyRef.current = true;
      setLoading(true);
      try {
        await verifyOtp(phoneNumber, otp);
        setVerified(true);
        await loginLocal(phoneNumber, displayName);
        await requestInitialAppPermissions();
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
      } catch (err) {
        Alert.alert('Login Failed', otpErrorMessage(err));
      } finally {
        busyRef.current = false;
        setLoading(false);
      }
    },
    [phoneNumber, displayName, loginLocal, navigation],
  );

  useEffect(
    () => onPhoneVerified(phoneNumber, () => completeLogin('')),
    [phoneNumber, completeLogin],
  );

  const canSubmit = !loading && (verified || code.length === 6);

  const handleVerify = () => {
    if (canSubmit) {
      completeLogin(code);
    }
  };

  const handleResend = async () => {
    setLoading(true);
    try {
      await sendOtp(phoneNumber);
      setCode('');
      setVerified(false);
      setResendSeconds(RESEND_SECONDS);
    } catch (err) {
      Alert.alert('Could Not Send OTP', otpErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
        <ArrowLeft size={22} color={colors.textPrimary} />
      </TouchableOpacity>

      <View style={styles.center}>
        <View style={styles.iconBox}>
          <KeyRound size={30} color={colors.primaryLight} />
        </View>
        <Text style={styles.title}>Verify {formatPhoneForDisplay(phoneNumber)}</Text>
        <Text style={styles.subtitle}>
          Enter the 6-digit SMS verification code sent to this number.
        </Text>

        <TextInput
          value={code}
          onChangeText={text => setCode(text.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          placeholder="• • • • • •"
          placeholderTextColor={colors.textMuted}
          style={styles.otpInput}
          maxLength={6}
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          returnKeyType="done"
          onSubmitEditing={handleVerify}
          autoFocus
        />

        <TouchableOpacity
          onPress={handleVerify}
          disabled={!canSubmit}
          style={[styles.button, !canSubmit && styles.buttonDisabled]}>
          {loading ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.buttonText}>Verify & Continue</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleResend}
          disabled={resendSeconds > 0 || loading}
          style={styles.resendBtn}>
          <Text style={[styles.resendText, resendSeconds > 0 && styles.resendMuted]}>
            {resendSeconds > 0 ? `Resend OTP in ${resendSeconds}s` : 'Resend OTP'}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.xl,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBox: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  otpInput: {
    width: '100%',
    height: 58,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    color: colors.textPrimary,
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 10,
    textAlign: 'center',
  },
  button: {
    width: '100%',
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  resendBtn: {
    marginTop: spacing.lg,
    padding: spacing.sm,
  },
  resendText: {
    ...typography.bodyMedium,
    color: colors.primaryLight,
  },
  resendMuted: {
    color: colors.textMuted,
  },
});
