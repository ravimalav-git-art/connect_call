import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  canInstallUpdates,
  downloadUpdate,
  fetchAvailableUpdate,
  getAppInfo,
  installUpdate,
  openInstallSettings,
  type UpdateInfo,
} from '../services/updateService';
import { colors, radius, spacing, typography } from '../theme/theme';
import { useCall } from './CallContext';

/** While the app stays open. */
const RECHECK_INTERVAL_MS = 5 * 60 * 1000;
/** When coming back to the app; stops quick app switching from checking every time. */
const RESUME_RECHECK_MS = 60 * 1000;
/** "Later" hides that version for this long. A newer version shows right away. */
const SNOOZE_MS = 60 * 60 * 1000;

type Phase = 'available' | 'downloading' | 'ready';

interface UpdateContextValue {
  versionName: string | null;
  checking: boolean;
  checkForUpdate: () => Promise<void>;
}

const UpdateContext = createContext<UpdateContextValue | undefined>(undefined);

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

export const UpdateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { incomingCall, activeCall } = useCall();
  const [versionName, setVersionName] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [phase, setPhase] = useState<Phase>('available');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const updateRef = useRef<UpdateInfo | null>(null);
  const lastCheckRef = useRef(0);
  const waitingForPermissionRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snoozedRef = useRef({ versionCode: 0, until: 0 });
  updateRef.current = update;

  const check = useCallback(async (manual: boolean): Promise<boolean> => {
    if (updateRef.current) {
      return false;
    }
    lastCheckRef.current = Date.now();
    if (manual) {
      setChecking(true);
    }
    try {
      const app = await getAppInfo();
      if (!app) {
        return false;
      }
      setVersionName(app.versionName);
      if (!app.updateRepo) {
        if (manual) {
          Alert.alert('Updates Unavailable', 'This build was not published from GitHub.');
        }
        return false;
      }
      const found = await fetchAvailableUpdate(app);
      // Another check may have opened the dialog in the meantime
      if (updateRef.current) {
        return false;
      }
      if (found) {
        const snoozed = snoozedRef.current;
        if (!manual && found.versionCode === snoozed.versionCode && Date.now() < snoozed.until) {
          return false;
        }
        setPhase('available');
        setError(null);
        setUpdate(found);
      } else if (manual) {
        Alert.alert('Up to Date', `You have the latest version (${app.versionName}).`);
      }
      return false;
    } catch (err) {
      // Automatic checks stay silent, e.g. when the phone is offline
      if (manual) {
        Alert.alert('Update Check Failed', errorMessage(err));
      }
      return true;
    } finally {
      if (manual) {
        setChecking(false);
      }
    }
  }, []);

  const startUpdate = useCallback(async () => {
    const target = updateRef.current;
    if (!target) {
      return;
    }
    setError(null);
    try {
      if (!(await canInstallUpdates())) {
        waitingForPermissionRef.current = true;
        await openInstallSettings();
        return;
      }
      setProgress(0);
      setPhase('downloading');
      await downloadUpdate(target.apkUrl, setProgress);
      setPhase('ready');
    } catch (err) {
      waitingForPermissionRef.current = false;
      setPhase('available');
      setError(errorMessage(err));
      return;
    }
    // Android blocks opening the installer from the background; the Install button covers that
    if (AppState.currentState === 'active') {
      installUpdate().catch(err => setError(errorMessage(err)));
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    check(false).then(hadError => {
      if (hadError && mounted && !retryTimerRef.current) {
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null;
          if (mounted && AppState.currentState === 'active') {
            check(false);
          }
        }, 4000);
      }
    });
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        return;
      }
      if (waitingForPermissionRef.current) {
        waitingForPermissionRef.current = false;
        canInstallUpdates()
          .then(allowed => {
            if (allowed) {
              startUpdate();
            } else {
              setError('Allow NEXORA to install apps, then tap Update Now again.');
            }
          })
          .catch(() => {});
      } else if (Date.now() - lastCheckRef.current > RESUME_RECHECK_MS) {
        check(false);
      }
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        check(false);
      }
    }, RECHECK_INTERVAL_MS);
    return () => {
      mounted = false;
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      sub.remove();
      clearInterval(timer);
    };
  }, [check, startUpdate]);

  const checkForUpdate = useCallback(async () => {
    await check(true);
  }, [check]);

  const dismiss = () => {
    if (phase !== 'downloading') {
      waitingForPermissionRef.current = false;
      if (update) {
        snoozedRef.current = {
          versionCode: update.versionCode,
          until: Date.now() + SNOOZE_MS,
        };
      }
      setUpdate(null);
    }
  };

  const handlePrimary = () => {
    if (phase === 'ready') {
      setError(null);
      installUpdate().catch(err => setError(errorMessage(err)));
    } else {
      startUpdate();
    }
  };

  // Never cover the call UI with the update dialog
  const visible = update !== null && !incomingCall && !activeCall;

  return (
    <UpdateContext.Provider value={{ versionName, checking, checkForUpdate }}>
      {children}
      <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.title}>Update Available</Text>
            <Text style={styles.version}>
              Version {update?.versionName}
              {versionName ? `  (you have ${versionName})` : ''}
            </Text>
            {!!update?.notes && (
              <ScrollView style={styles.notesBox}>
                <Text style={styles.notes}>{update.notes}</Text>
              </ScrollView>
            )}
            {!!error && <Text style={styles.error}>{error}</Text>}

            {phase === 'downloading' ? (
              <View style={styles.progressWrap}>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${progress}%` }]} />
                </View>
                <Text style={styles.notes}>Downloading… {progress}%</Text>
              </View>
            ) : (
              <View style={styles.actions}>
                <TouchableOpacity onPress={dismiss} style={styles.laterBtn}>
                  <Text style={styles.laterText}>Later</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handlePrimary} style={styles.updateBtn}>
                  <Text style={styles.updateText}>
                    {phase === 'ready' ? 'Install Now' : 'Update Now'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </UpdateContext.Provider>
  );
};

export function useAppUpdate(): UpdateContextValue {
  const ctx = useContext(UpdateContext);
  if (!ctx) {
    throw new Error('useAppUpdate must be used inside UpdateProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  version: {
    ...typography.bodyMedium,
    color: colors.primaryLight,
    marginTop: spacing.xs,
  },
  notesBox: {
    maxHeight: 160,
    marginTop: spacing.md,
  },
  notes: {
    ...typography.description,
    color: colors.textSecondary,
  },
  error: {
    ...typography.description,
    color: colors.danger,
    marginTop: spacing.md,
  },
  progressWrap: {
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceElevated,
    overflow: 'hidden',
  },
  fill: {
    height: 8,
    backgroundColor: colors.primary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  laterBtn: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterText: {
    ...typography.bodyMedium,
    color: colors.textSecondary,
  },
  updateBtn: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateText: {
    ...typography.bodyMedium,
    color: colors.white,
    fontWeight: '700',
  },
});
