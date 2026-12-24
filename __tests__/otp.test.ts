import { getAuth, signInWithPhoneNumber, signOut } from '@react-native-firebase/auth';
import { otpErrorMessage, sendOtp, signOutPhoneAuth, verifyOtp } from '../src/services/otpService';

const PHONE = '+919876543210';
const auth: { currentUser: { phoneNumber: string } | null } = { currentUser: null };
const confirm = jest.fn();

beforeEach(async () => {
  jest.clearAllMocks();
  auth.currentUser = null;
  (getAuth as jest.Mock).mockReturnValue(auth);
  (signInWithPhoneNumber as jest.Mock).mockResolvedValue({ confirm });
  (signOut as jest.Mock).mockImplementation(async () => {
    auth.currentUser = null;
  });
  await signOutPhoneAuth();
});

test('checks the typed code with Firebase', async () => {
  confirm.mockResolvedValue({});
  await sendOtp(PHONE);
  await verifyOtp(PHONE, '123456');
  expect(confirm).toHaveBeenCalledWith('123456');
});

test('a wrong code does not verify', async () => {
  confirm.mockRejectedValue({ code: 'auth/invalid-verification-code' });
  await sendOtp(PHONE);
  await expect(verifyOtp(PHONE, '000000')).rejects.toBeTruthy();
});

test('a code cannot be used without a pending request for that number', async () => {
  await expect(verifyOtp(PHONE, '123456')).rejects.toMatchObject({ code: 'auth/session-expired' });
  await sendOtp(PHONE);
  await expect(verifyOtp('+911111111111', '123456')).rejects.toBeTruthy();
});

test('an old session is ended before a new code is sent', async () => {
  auth.currentUser = { phoneNumber: PHONE };
  await sendOtp(PHONE);
  expect(signOut).toHaveBeenCalled();
  expect(auth.currentUser).toBeNull();
});

test('accepts automatic SMS verification', async () => {
  await sendOtp(PHONE);
  auth.currentUser = { phoneNumber: PHONE };
  await verifyOtp(PHONE, '');
  expect(confirm).not.toHaveBeenCalled();
});

test('explains a missing Firebase setup', () => {
  expect(otpErrorMessage(new Error("No Firebase App '[DEFAULT]' has been created"))).toMatch(
    /google-services\.json/,
  );
});
