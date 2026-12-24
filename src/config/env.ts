export interface AppEnvConfig {
  firebaseFunctionsRegion: string;
  callRingTimeoutMs: number;
  defaultCountryCode: string;
  fallbackStunUrls: string[];
  turnServerUrl: string;
  turnUsername: string;
  turnCredential: string;
}

/**
 * Runtime configuration for ConnectCall.
 * Keep secrets (like Firebase Admin credentials) strictly in Cloud Functions, never here.
 * For production TURN relay, populate turnServerUrl/turnUsername/turnCredential via
 * Cloud Function `getIceServers` (preferred) or build-time env injection.
 */
export const ENV: AppEnvConfig = {
  firebaseFunctionsRegion: 'us-central1',
  callRingTimeoutMs: 45_000,
  defaultCountryCode: '+91',
  fallbackStunUrls: [
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302',
    'stun:stun.cloudflare.com:3478',
  ],
  turnServerUrl: '',
  turnUsername: '',
  turnCredential: '',
};
