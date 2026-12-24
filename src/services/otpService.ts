import {
  getAuth,
  onAuthStateChanged,
  signInWithPhoneNumber,
  signOut,
  type ConfirmationResult,
} from '@react-native-firebase/auth';

// Kept here because a ConfirmationResult holds functions and cannot be a navigation param
let pending: { phoneNumber: string; confirmation: ConfirmationResult } | null = null;

export async function signOutPhoneAuth(): Promise<void> {
  pending = null;
  try {
    const auth = getAuth();
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // Firebase is not configured, so there is no Firebase session to end
  }
}

/** Asks Firebase to send a real SMS with a fresh code. */
export async function sendOtp(phoneNumber: string): Promise<void> {
  // An older session for this number must not count as a new verification
  await signOutPhoneAuth();
  const confirmation = await signInWithPhoneNumber(getAuth(), phoneNumber);
  pending = { phoneNumber, confirmation };
}

/** Resolves only if Firebase has confirmed that the user owns this number. */
export async function verifyOtp(phoneNumber: string, code: string): Promise<void> {
  // Android may already have read the SMS and signed in; the code is then used up
  if (getAuth().currentUser?.phoneNumber === phoneNumber) {
    return;
  }
  if (pending?.phoneNumber !== phoneNumber) {
    throw Object.assign(new Error('No pending code'), { code: 'auth/session-expired' });
  }
  await pending.confirmation.confirm(code);
}

/** Fires when Android verifies the SMS automatically, without the user typing the code. */
export function onPhoneVerified(phoneNumber: string, callback: () => void): () => void {
  return onAuthStateChanged(getAuth(), user => {
    if (user?.phoneNumber === phoneNumber) {
      callback();
    }
  });
}

export function otpErrorMessage(err: unknown): string {
  const code = String((err as { code?: unknown } | null)?.code ?? '');
  const message = err instanceof Error ? err.message : '';
  if (code === 'app/no-app' || /no firebase app/i.test(message)) {
    return 'OTP login is not set up in this build (google-services.json is missing).';
  }
  switch (code) {
    case 'auth/invalid-verification-code':
      return 'Wrong OTP. Please check the SMS and try again.';
    case 'auth/session-expired':
    case 'auth/code-expired':
      return 'This OTP has expired. Please tap Resend OTP.';
    case 'auth/invalid-phone-number':
      return 'This mobile number is not valid.';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Too many OTP requests. Please try again later.';
    case 'auth/network-request-failed':
      return 'No internet connection. Please try again.';
    default:
      return message || 'Something went wrong. Please try again.';
  }
}
