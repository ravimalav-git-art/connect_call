import {
  Activity,
  Award,
  Flame,
  Footprints,
  MapPin,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import {
  computeStepMetrics,
  getLast7DayKeys,
  getTodayKey,
  loadPedometerState,
  type PedometerState,
  savePedometerState,
  startHardwarePedometer,
} from '../services/pedometerService';
import { colors, radius, spacing, typography } from '../theme/theme';

const GOAL_PRESETS = [4000, 6000, 8000, 10000, 12000];
const RING_SIZE = 216;
const STROKE_WIDTH = 15;
const RING_RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const PedometerScreen: React.FC = () => {
  const [pedometer, setPedometer] = useState<PedometerState>({
    dailyGoal: 8000,
    strideLengthMeters: 0.76,
    history: {},
    activeMinutesByDay: {},
  });
  const [tracking, setTracking] = useState(false);
  const [sensorStatus, setSensorStatus] = useState<'ready' | 'active' | 'unavailable'>('ready');
  const cleanupRef = useRef<(() => void) | null>(null);
  const pulse = useSharedValue(1);

  const todayKey = getTodayKey();
  const todaySteps = pedometer.history[todayKey] || 0;

  useEffect(() => {
    loadPedometerState().then(setPedometer);
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (tracking) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.12, { duration: 750, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      );
    } else {
      pulse.value = withTiming(1, { duration: 250 });
    }
  }, [tracking, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const addSteps = useCallback((delta: number) => {
    setPedometer(prev => {
      const key = getTodayKey();
      const updated: PedometerState = {
        ...prev,
        history: {
          ...prev.history,
          [key]: (prev.history[key] || 0) + delta,
        },
      };
      savePedometerState(updated);
      return updated;
    });
  }, []);

  const handleToggleTracking = async () => {
    if (tracking) {
      cleanupRef.current?.();
      cleanupRef.current = null;
      setTracking(false);
      setSensorStatus('ready');
      return;
    }

    const res = await startHardwarePedometer(addSteps);
    if (res.started) {
      cleanupRef.current = res.cleanup;
      setTracking(true);
      setSensorStatus('active');
    } else {
      setTracking(false);
      setSensorStatus('unavailable');
    }
  };

  // Auto-start tracking on screen mount
  useEffect(() => {
    let active = true;
    startHardwarePedometer(addSteps).then(res => {
      if (!active) {
        res.cleanup();
        return;
      }
      if (res.started) {
        cleanupRef.current = res.cleanup;
        setTracking(true);
        setSensorStatus('active');
      } else {
        setSensorStatus('unavailable');
      }
    });
    return () => {
      active = false;
    };
  }, [addSteps]);

  const handleSelectGoal = (goal: number) => {
    setPedometer(prev => {
      const updated = { ...prev, dailyGoal: goal };
      savePedometerState(updated);
      return updated;
    });
  };

  const handleResetToday = () => {
    setPedometer(prev => {
      const updated: PedometerState = {
        ...prev,
        history: {
          ...prev.history,
          [getTodayKey()]: 0,
        },
      };
      savePedometerState(updated);
      return updated;
    });
  };

  const metrics = useMemo(
    () => computeStepMetrics(todaySteps, pedometer.strideLengthMeters),
    [todaySteps, pedometer.strideLengthMeters],
  );

  const progress = Math.min(1, todaySteps / Math.max(1, pedometer.dailyGoal));
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  const percent = Math.round(progress * 100);

  const last7Days = useMemo(() => {
    const keys = getLast7DayKeys();
    const maxVal = Math.max(
      pedometer.dailyGoal,
      ...keys.map(k => pedometer.history[k.key] || 0),
    );
    return keys.map(k => {
      const steps = pedometer.history[k.key] || 0;
      return {
        ...k,
        steps,
        ratio: Math.max(0.06, steps / Math.max(1, maxVal)),
      };
    });
  }, [pedometer.history, pedometer.dailyGoal]);

  const streakDays = useMemo(() => {
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 30; i++) {
      const key = getTodayKey(d);
      if ((pedometer.history[key] || 0) >= pedometer.dailyGoal) {
        streak += 1;
      } else if (i > 0) {
        break;
      }
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }, [pedometer.history, pedometer.dailyGoal]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.bigHeading}>Step Tracker</Text>
          <Text style={styles.subHeading}>
            {sensorStatus === 'active'
              ? 'Live Android Motion Sensor Active'
              : sensorStatus === 'unavailable'
                ? 'Grant Physical Activity permission or tap +10'
                : 'Pedometer Paused'}
          </Text>
        </View>
        <View style={styles.streakBadge}>
          <Award size={16} color={colors.accentAmber} />
          <Text style={styles.streakText}>{streakDays}d Streak</Text>
        </View>
      </View>

      {/* Main Circular Progress Ring */}
      <Animated.View entering={FadeInDown.duration(350)} style={styles.ringCard}>
        <View style={styles.ringWrap}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Defs>
              <LinearGradient id="stepGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={colors.primaryGlow} />
                <Stop offset="100%" stopColor={colors.accentCyan} />
              </LinearGradient>
            </Defs>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.surfaceElevated}
              strokeWidth={STROKE_WIDTH}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke="url(#stepGrad)"
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              rotation="-90"
              origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
              fill="none"
            />
          </Svg>

          <View style={styles.ringCenter}>
            <Animated.View style={pulseStyle}>
              <Footprints size={28} color={colors.primaryGlow} />
            </Animated.View>
            <Text style={styles.stepsBig}>{todaySteps.toLocaleString()}</Text>
            <Text style={styles.goalLabel}>
              of {pedometer.dailyGoal.toLocaleString()} steps ({percent}%)
            </Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          <TouchableOpacity
            onPress={handleToggleTracking}
            style={[styles.primaryBtn, tracking && styles.pauseBtn]}>
            {tracking ? (
              <Pause size={18} color={colors.white} />
            ) : (
              <Play size={18} color={colors.white} />
            )}
            <Text style={styles.primaryBtnText}>
              {tracking ? 'Pause Sensor' : 'Start Walking'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => addSteps(10)} style={styles.iconActionBtn}>
            <Plus size={18} color={colors.primaryGlow} />
            <Text style={styles.iconActionText}>+10</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleResetToday} style={styles.iconActionBtn}>
            <RotateCcw size={17} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* Live Metrics Grid */}
      <View style={styles.metricsGrid}>
        <View style={styles.metricCard}>
          <View style={[styles.metricIcon, { backgroundColor: colors.accentCyanMuted }]}>
            <MapPin size={18} color={colors.accentCyan} />
          </View>
          <Text style={styles.metricVal}>{metrics.distanceKm} km</Text>
          <Text style={styles.metricLbl}>{metrics.distanceMeters} meters walked</Text>
        </View>

        <View style={styles.metricCard}>
          <View style={[styles.metricIcon, { backgroundColor: colors.accentAmberMuted }]}>
            <Flame size={18} color={colors.accentAmber} />
          </View>
          <Text style={styles.metricVal}>{metrics.calories} kcal</Text>
          <Text style={styles.metricLbl}>Estimated burn</Text>
        </View>

        <View style={styles.metricCard}>
          <View style={[styles.metricIcon, { backgroundColor: colors.primaryMuted }]}>
            <Timer size={18} color={colors.primaryGlow} />
          </View>
          <Text style={styles.metricVal}>{metrics.activeMinutes} min</Text>
          <Text style={styles.metricLbl}>Active walk time</Text>
        </View>

        <View style={styles.metricCard}>
          <View style={[styles.metricIcon, { backgroundColor: colors.accentPurpleMuted }]}>
            <Activity size={18} color={colors.accentPurple} />
          </View>
          <Text style={styles.metricVal}>
            {Math.max(0, pedometer.dailyGoal - todaySteps).toLocaleString()}
          </Text>
          <Text style={styles.metricLbl}>Steps left to goal</Text>
        </View>
      </View>

      {/* Daily Goal Presets */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Daily Step Target</Text>
        <View style={styles.goalRow}>
          {GOAL_PRESETS.map(g => {
            const selected = pedometer.dailyGoal === g;
            return (
              <TouchableOpacity
                key={g}
                onPress={() => handleSelectGoal(g)}
                style={[styles.goalChip, selected && styles.goalChipActive]}>
                <Text style={[styles.goalChipText, selected && styles.goalChipTextActive]}>
                  {g / 1000}k
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* 7-Day Activity Chart */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Last 7 Days Activity</Text>
        <View style={styles.chartRow}>
          {last7Days.map(day => (
            <View key={day.key} style={styles.barCol}>
              <Text style={styles.barVal}>
                {day.steps >= 1000 ? `${(day.steps / 1000).toFixed(1)}k` : day.steps}
              </Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${Math.round(day.ratio * 100)}%`,
                      backgroundColor:
                        day.label === 'Today' ? colors.primaryGlow : colors.accentCyan,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.barLbl, day.label === 'Today' && styles.barLblActive]}>
                {day.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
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
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  bigHeading: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  subHeading: {
    ...typography.caption,
    color: colors.primaryGlow,
    marginTop: 2,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accentAmberMuted,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.3)',
  },
  streakText: {
    ...typography.small,
    color: colors.accentAmber,
  },
  ringCard: {
    margin: spacing.lg,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderBright,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
  },
  stepsBig: {
    ...typography.bigHeading,
    fontSize: 36,
    color: colors.textPrimary,
    marginTop: 6,
  },
  goalLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xl,
    width: '100%',
  },
  primaryBtn: {
    flex: 1,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pauseBtn: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  primaryBtnText: {
    ...typography.bodyMedium,
    color: colors.white,
    fontWeight: '700',
  },
  iconActionBtn: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  iconActionText: {
    ...typography.small,
    color: colors.primaryGlow,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  metricCard: {
    width: '48.5%',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  metricVal: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  metricLbl: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  sectionCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    ...typography.subHeading,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    marginBottom: spacing.md,
  },
  goalRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  goalChip: {
    flex: 1,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalChipActive: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primaryGlow,
  },
  goalChipText: {
    ...typography.small,
    color: colors.textSecondary,
  },
  goalChipTextActive: {
    color: colors.primaryGlow,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 140,
    gap: 6,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barVal: {
    fontSize: 10,
    color: colors.textMuted,
    marginBottom: 4,
  },
  barTrack: {
    width: 18,
    height: 92,
    borderRadius: 9,
    backgroundColor: colors.surfaceElevated,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 9,
  },
  barLbl: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 6,
  },
  barLblActive: {
    color: colors.primaryGlow,
    fontWeight: '700',
  },
});
