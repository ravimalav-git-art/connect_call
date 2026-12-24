import { cloudRelay } from '../src/services/cloudRelayService';
import {
  DEFAULT_SERVER_URL,
  getServerUrl,
  isCloudMode,
  loginWithPhoneServer,
  searchUsersServer,
} from '../src/services/localServerService';

afterAll(() => {
  cloudRelay.disconnect(false);
});

describe('zero-dependency cloud mode', () => {
  it('defaults to global cloud mode with no LAN server dependency', async () => {
    const url = await getServerUrl();
    expect(url).toBe(DEFAULT_SERVER_URL);
    expect(isCloudMode(url)).toBe(true);
  });

  it('logs in locally without a PC server and resolves direct mobile search', async () => {
    const res = await loginWithPhoneServer({
      phoneNumber: '+919876543210',
      displayName: 'Nitin Kumar',
    });
    expect(res.user.uid).toBe('cc_919876543210');
    expect(res.user.displayName).toBe('Nitin Kumar');

    const found = await searchUsersServer('+918619159188', res.user.uid);
    expect(found.length).toBeGreaterThan(0);
    expect(found[0].uid).toBe('cc_918619159188');
  });
});
