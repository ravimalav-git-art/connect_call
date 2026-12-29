import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, type AppStateStatus, NativeModules, Platform } from 'react-native';
import {
  DEFAULT_SERVER_URL,
  fetchUserProfileServer,
  getServerUrl,
  loadSavedUserSession,
  loginWithPhoneServer,
  realtimeHub,
  saveUserSession,
  setServerUrl as persistServerUrl,
  updateProfileServer,
} from '../services/localServerService';
import { startAttachmentTransfers } from '../services/attachmentService';
import { signOutPhoneAuth } from '../services/otpService';
import {
  DEFAULT_SETTINGS,
  loadAppSettings,
  saveAppSettings,
} from '../services/settingsService';
import type { AppSettings, UserProfile } from '../types/models';

interface AuthContextValue {
  firebaseUser: { uid: string; phoneNumber: string } | null;
  profile: UserProfile | null;
  initializing: boolean;
  settings: AppSettings;
  serverUrl: string;
  updateServerUrl: (url: string) => Promise<string>;
  loginLocal: (phoneNumber: string, displayName?: string) => Promise<UserProfile>;
  updateLocalProfile: (displayName: string, about?: string) => Promise<UserProfile>;
  refreshProfile: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [serverUrl, setServerUrlState] = useState(DEFAULT_SERVER_URL);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const [loadedSettings, loadedUrl, savedUser] = await Promise.all([
          loadAppSettings(),
          getServerUrl(),
          loadSavedUserSession(),
        ]);
        if (!mounted) {
          return;
        }
        setSettings(loadedSettings);
        setServerUrlState(loadedUrl);

        if (savedUser) {
          setProfile(savedUser);
          realtimeHub.connect(savedUser.uid, savedUser);
          if (Platform.OS === 'android') {
            NativeModules.CallBridgeModule?.setActiveUser?.(savedUser.uid);
          }
          fetchUserProfileServer(savedUser.uid)
            .then(fresh => {
              if (fresh && mounted) {
                setProfile(fresh);
                saveUserSession(fresh);
              }
            })
            .catch(() => {});
        }
      } finally {
        if (mounted) {
          setInitializing(false);
        }
      }
    };
    init();

    return () => {
      mounted = false;
      realtimeHub.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!profile) {
      return;
    }
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        realtimeHub.connect(profile.uid, profile);
      }
    };
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [profile]);

  const uid = profile?.uid;
  useEffect(() => (uid ? startAttachmentTransfers(uid) : undefined), [uid]);

  const updateServerUrl = useCallback(async (url: string) => {
    const clean = await persistServerUrl(url);
    setServerUrlState(clean);
    return clean;
  }, []);

  const loginLocal = useCallback(async (phoneNumber: string, displayName?: string) => {
    const res = await loginWithPhoneServer({ phoneNumber, displayName });
    setProfile(res.user);
    realtimeHub.connect(res.user.uid, res.user);
    if (Platform.OS === 'android') {
      NativeModules.CallBridgeModule?.setActiveUser?.(res.user.uid);
    }
    return res.user;
  }, []);

  const updateLocalProfile = useCallback(
    async (displayName: string, about?: string) => {
      if (!profile) {
        throw new Error('Not signed in');
      }
      const updated = await updateProfileServer({
        uid: profile.uid,
        displayName,
        about,
      });
      setProfile(updated);
      return updated;
    },
    [profile],
  );

  const refreshProfile = useCallback(async () => {
    if (!profile) {
      return;
    }
    const fetched = await fetchUserProfileServer(profile.uid);
    if (fetched) {
      setProfile(fetched);
      await saveUserSession(fetched);
    }
  }, [profile]);

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next = { ...settings, ...partial };
      setSettings(next);
      await saveAppSettings(next);
    },
    [settings],
  );

  const logout = useCallback(async () => {
    realtimeHub.disconnect();
    if (Platform.OS === 'android') {
      NativeModules.CallBridgeModule?.setActiveUser?.(null);
    }
    await saveUserSession(null);
    await signOutPhoneAuth();
    setProfile(null);
  }, []);

  const firebaseUser = profile
    ? { uid: profile.uid, phoneNumber: profile.phoneNumber }
    : null;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        initializing,
        settings,
        serverUrl,
        updateServerUrl,
        loginLocal,
        updateLocalProfile,
        refreshProfile,
        updateSettings,
        logout,
      }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
