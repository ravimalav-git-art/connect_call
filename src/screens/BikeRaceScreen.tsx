import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronLeft, ChevronRight, Flame, Heart, Trophy, Zap } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  type LayoutChangeEvent,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { GameLayout, type GamePhase } from '../components/GameLayout';
import {
  MULTI_BIKE_HEIGHT,
  MULTI_BIKE_LANES,
  MULTI_BIKE_Y,
  MULTI_CAR_HEIGHT,
  MULTI_PICKUP_HEIGHT,
  MULTI_START_LIVES,
  type MultiBikeState,
  SUPERBIKES,
  createMultiBikeRace,
  multiBikeScore,
  steerMultiBike,
  stepMultiBikeRace,
  triggerBikeNitro,
} from '../games/bikeRace';
import { useBestScore } from '../games/useBestScore';
import { colors, fontFamilies, radius, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'BikeRace'>;

const BIKE_STORAGE_KEY = 'connectcall_superbike_model_v1';
const CAR_COLORS = ['#EF4444', '#38BDF8', '#A78BFA', '#F59E0B', '#F1F5F9', '#FB7185'];
const DASHES = [0, 1, 2, 3, 4, 5];
const DASH_SPACING = 0.22;
const LANE_LINES = Array.from({ length: MULTI_BIKE_LANES - 1 }, (_, i) => i + 1);
const LIFE_SLOTS = Array.from({ length: MULTI_START_LIVES }, (_, i) => i);

interface BikeSpriteProps {
  body: string;
  trim: string;
  helmet: string;
  lean?: number;
  isNitro?: boolean;
  isRival?: boolean;
}

const SuperbikeSprite: React.FC<BikeSpriteProps> = ({
  body,
  trim,
  helmet,
  lean = 0,
  isNitro = false,
  isRival = false,
}) => (
  <View
    style={[
      styles.bikeWrap,
      isRival && styles.rivalBikeOpacity,
      {
        transform: [{ rotateZ: `${lean * 11}deg` }],
      },
    ]}>
    {/* Front Tire */}
    <View style={styles.frontWheel} />
    {/* Windscreen & Fairing */}
    <View style={[styles.fairing, { backgroundColor: body, borderColor: trim }]}>
      <View style={styles.visor} />
    </View>
    {/* Handlebar */}
    <View style={styles.handlebar} />
    {/* Rider + Helmet */}
    <View style={[styles.riderBody, isRival && styles.rivalRiderBody]}>
      <View style={[styles.helmet, { backgroundColor: helmet, borderColor: trim }]} />
    </View>
    {/* Tail & Twin Exhausts */}
    <View style={[styles.tailSection, { backgroundColor: body }]} />
    <View style={styles.rearWheel} />
    {isNitro && (
      <View style={styles.nitroFlames}>
        <View style={styles.flameOuter} />
        <View style={styles.flameInner} />
      </View>
    )}
  </View>
);

export const BikeRaceScreen: React.FC<Props> = ({ navigation }) => {
  const isFocused = useIsFocused();
  const [selectedBikeId, setSelectedBikeId] = useState(SUPERBIKES[0].id);
  const [race, setRace] = useState<MultiBikeState>(() => createMultiBikeRace(SUPERBIKES[0].id));
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [best, submitScore] = useBestScore('bike');
  const [road, setRoad] = useState({ width: 0, height: 0 });
  const raceRef = useRef(race);

  const update = (next: MultiBikeState) => {
    raceRef.current = next;
    setRace(next);
  };

  const steer = (delta: -1 | 1) => update(steerMultiBike(raceRef.current, delta));
  const boost = () => update(triggerBikeNitro(raceRef.current));

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14,
      onPanResponderRelease: (_, g) => steer(g.dx > 0 ? 1 : -1),
    }),
  ).current;

  useEffect(() => {
    AsyncStorage.getItem(BIKE_STORAGE_KEY)
      .then(id => {
        if (id && SUPERBIKES.some(b => b.id === id)) {
          setSelectedBikeId(id);
          update(createMultiBikeRace(id));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (phase !== 'playing') {
      return;
    }
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now: number) {
      const next = stepMultiBikeRace(
        raceRef.current,
        last === null ? 0 : (now - last) / 1000,
      );
      last = now;
      update(next);
      if (next.over) {
        setPhase('over');
        submitScore(multiBikeScore(next));
        return;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [phase, submitScore]);

  // Pause when a call comes in or the app is left
  useEffect(() => {
    const pause = () => setPhase(p => (p === 'playing' ? 'paused' : p));
    if (!isFocused) {
      pause();
    }
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        pause();
      }
    });
    return () => sub.remove();
  }, [isFocused]);

  const handlePlay = () => {
    if (phase !== 'paused') {
      update(createMultiBikeRace(selectedBikeId));
    }
    setPhase('playing');
  };

  const selectBike = (bikeId: string) => {
    setSelectedBikeId(bikeId);
    update(createMultiBikeRace(bikeId));
    AsyncStorage.setItem(BIKE_STORAGE_KEY, bikeId).catch(() => {});
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setRoad({ width: Math.min(width, height * 0.84), height });
  };

  const laneWidth = road.width / MULTI_BIKE_LANES;
  const place = (lane: number, y: number, height: number, widthRatio: number) => ({
    left: laneWidth * (lane + (1 - widthRatio) / 2),
    top: (y - height / 2) * road.height,
    width: laneWidth * widthRatio,
    height: height * road.height,
  });

  const playerModel = SUPERBIKES.find(b => b.id === selectedBikeId) || SUPERBIKES[0];
  const isShieldFlicker =
    race.safeLeft > 0 && race.nitroLeft === 0 && Math.floor(race.safeLeft * 8) % 2 === 0;
  const choosing = phase === 'ready' || phase === 'over';

  return (
    <GameLayout
      title="Moto GP Race (6 Bikes)"
      hint="Choose your Superbike! Swipe or tap left/right to weave past 5 rival racers & traffic. Tap NITRO for 330+ km/h boost."
      phase={phase}
      score={multiBikeScore(race)}
      best={best}
      onBack={() => navigation.goBack()}
      onPlay={handlePlay}
      onPause={() => setPhase('paused')}
      controls={
        <View style={styles.bottomControls}>
          {choosing ? (
            <View style={styles.garageWrap}>
              <Text style={styles.garageTitle}>Select Your Superbike</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.garageRow}>
                {SUPERBIKES.map(bike => {
                  const active = bike.id === selectedBikeId;
                  return (
                    <TouchableOpacity
                      key={bike.id}
                      onPress={() => selectBike(bike.id)}
                      style={[styles.garageChip, active && styles.garageChipActive]}>
                      <View style={[styles.bikeDot, { backgroundColor: bike.body }]} />
                      <View>
                        <Text style={styles.garageName}>{bike.name}</Text>
                        <Text style={styles.garageSpeed}>{bike.topKmh} km/h</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ) : (
            <View style={styles.controls}>
              <TouchableOpacity
                onPressIn={() => steer(-1)}
                style={styles.steerBtn}
                accessibilityLabel="Left">
                <ChevronLeft size={34} color={colors.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity
                onPressIn={boost}
                disabled={race.nitroCharges <= 0 || race.nitroLeft > 0}
                style={[
                  styles.nitroBtn,
                  race.nitroLeft > 0 && styles.nitroBtnActive,
                  race.nitroCharges <= 0 && race.nitroLeft === 0 && styles.nitroBtnDisabled,
                ]}>
                <Zap size={22} color={colors.white} />
                <Text style={styles.nitroBtnText}>
                  {race.nitroLeft > 0 ? 'BOOSTING' : `NITRO (${race.nitroCharges})`}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPressIn={() => steer(1)}
                style={styles.steerBtn}
                accessibilityLabel="Right">
                <ChevronRight size={34} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      }>
      <View style={styles.roadWrap}>
        {/* Championship HUD */}
        <View style={styles.hudRow}>
          <View style={styles.hudBadge}>
            <Trophy size={13} color={colors.accentAmber} />
            <Text style={styles.hudPos}>P{race.rank}/6</Text>
          </View>
          <View style={styles.hudBadge}>
            <Text
              style={[
                styles.hudSpeed,
                race.nitroLeft > 0 && { color: colors.accentCyan },
              ]}>
              {race.speedKmh} KM/H
            </Text>
          </View>
          <View style={styles.hudBadge}>
            <Text style={styles.hudOvertakes}>+{race.overtakes} passed</Text>
          </View>
          <View style={styles.livesRow}>
            {LIFE_SLOTS.map(i => (
              <Heart
                key={i}
                size={14}
                color={i < race.lives ? colors.danger : colors.textMuted}
                fill={i < race.lives ? colors.danger : 'transparent'}
              />
            ))}
          </View>
        </View>

        <View style={styles.roadArea} onLayout={handleLayout} {...panResponder.panHandlers}>
          <View style={[styles.road, road]}>
            {/* Track Curbs */}
            <View style={styles.curbLeft} />
            <View style={styles.curbRight} />

            {/* Moving Lane Markings */}
            {LANE_LINES.map(line =>
              DASHES.map(i => (
                <View
                  key={`${line}-${i}`}
                  style={[
                    styles.dash,
                    {
                      left: laneWidth * line - 2,
                      top: ((race.distance % DASH_SPACING) + (i - 1) * DASH_SPACING) * road.height,
                      height: road.height * 0.1,
                    },
                  ]}
                />
              )),
            )}

            {/* Highway Traffic & Pickups */}
            {race.items.map(item =>
              item.kind === 'car' ? (
                <View
                  key={item.id}
                  style={[
                    styles.car,
                    place(item.lane, item.y, MULTI_CAR_HEIGHT, 0.56),
                    { backgroundColor: CAR_COLORS[item.color % CAR_COLORS.length] },
                  ]}>
                  <View style={styles.carGlass} />
                  <View style={styles.carGlass} />
                </View>
              ) : item.kind === 'nitro' ? (
                <View
                  key={item.id}
                  style={[styles.coinSlot, place(item.lane, item.y, MULTI_PICKUP_HEIGHT, 1)]}>
                  <View style={styles.nitroPickup}>
                    <Flame size={14} color={colors.white} />
                  </View>
                </View>
              ) : (
                <View
                  key={item.id}
                  style={[styles.coinSlot, place(item.lane, item.y, MULTI_PICKUP_HEIGHT, 1)]}>
                  <View style={styles.coin} />
                </View>
              ),
            )}

            {/* 5 AI Rival Superbikes */}
            {race.rivals
              .filter(r => r.y > -0.2 && r.y < 1.2)
              .map(r => {
                const rm = SUPERBIKES[r.modelIdx] || SUPERBIKES[1];
                return (
                  <View
                    key={`rival-${r.id}`}
                    style={[styles.racerSlot, place(r.lane, r.y, MULTI_BIKE_HEIGHT, 0.44)]}>
                    <SuperbikeSprite
                      body={rm.body}
                      trim={rm.trim}
                      helmet={rm.helmet}
                      isRival
                    />
                  </View>
                );
              })}

            {/* Player Superbike */}
            <View
              style={[
                styles.racerSlot,
                place(race.lane, MULTI_BIKE_Y, MULTI_BIKE_HEIGHT, 0.46),
                isShieldFlicker && styles.flickerBike,
              ]}>
              <SuperbikeSprite
                body={playerModel.body}
                trim={playerModel.trim}
                helmet={playerModel.helmet}
                lean={race.lean}
                isNitro={race.nitroLeft > 0}
              />
            </View>
          </View>
        </View>
      </View>
    </GameLayout>
  );
};

const styles = StyleSheet.create({
  roadWrap: {
    flex: 1,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: 6,
  },
  hudBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hudPos: {
    fontFamily: fontFamilies.mono,
    fontSize: 12,
    fontWeight: '800',
    color: colors.accentAmber,
  },
  hudSpeed: {
    fontFamily: fontFamilies.mono,
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryGlow,
  },
  hudOvertakes: {
    ...typography.small,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  livesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  roadArea: {
    flex: 1,
    alignItems: 'center',
  },
  road: {
    backgroundColor: '#151E28',
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  curbLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
    backgroundColor: '#EF4444',
  },
  curbRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 6,
    backgroundColor: '#38BDF8',
  },
  dash: {
    position: 'absolute',
    width: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(241, 245, 249, 0.42)',
  },
  car: {
    position: 'absolute',
    borderRadius: 10,
    paddingVertical: '14%',
    paddingHorizontal: '14%',
    justifyContent: 'space-between',
  },
  carGlass: {
    height: '24%',
    borderRadius: 4,
    backgroundColor: 'rgba(6, 11, 16, 0.68)',
  },
  coinSlot: {
    position: 'absolute',
    alignItems: 'center',
  },
  coin: {
    height: '100%',
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: colors.accentAmber,
    borderWidth: 3,
    borderColor: colors.warning,
  },
  nitroPickup: {
    height: '100%',
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: '#0284C7',
    borderWidth: 2,
    borderColor: colors.accentCyan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  racerSlot: {
    position: 'absolute',
  },
  bikeWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rivalBikeOpacity: {
    opacity: 0.94,
  },
  flickerBike: {
    opacity: 0.4,
  },
  frontWheel: {
    width: 7,
    height: '21%',
    borderRadius: 4,
    backgroundColor: colors.black,
    borderWidth: 1,
    borderColor: colors.textMuted,
  },
  fairing: {
    width: '68%',
    height: '24%',
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visor: {
    width: '62%',
    height: '45%',
    borderRadius: 3,
    backgroundColor: 'rgba(6, 11, 16, 0.78)',
  },
  handlebar: {
    position: 'absolute',
    top: '27%',
    width: '96%',
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.textSecondary,
  },
  riderBody: {
    width: '62%',
    height: '28%',
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rivalRiderBody: {
    backgroundColor: '#1E293B',
  },
  helmet: {
    height: '76%',
    aspectRatio: 1,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  tailSection: {
    width: '44%',
    height: '14%',
    borderRadius: 4,
  },
  rearWheel: {
    width: 9,
    height: '20%',
    borderRadius: 4,
    backgroundColor: colors.black,
    borderWidth: 1,
    borderColor: colors.textMuted,
  },
  nitroFlames: {
    position: 'absolute',
    bottom: -14,
    alignItems: 'center',
  },
  flameOuter: {
    width: 12,
    height: 16,
    borderRadius: 6,
    backgroundColor: colors.accentCyan,
  },
  flameInner: {
    position: 'absolute',
    top: 2,
    width: 6,
    height: 10,
    borderRadius: 3,
    backgroundColor: colors.accentAmber,
  },
  bottomControls: {
    width: '100%',
  },
  garageWrap: {
    gap: 6,
  },
  garageTitle: {
    ...typography.small,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  garageRow: {
    gap: 8,
    paddingHorizontal: 4,
  },
  garageChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  garageChipActive: {
    borderColor: colors.primaryGlow,
    backgroundColor: colors.primaryMuted,
  },
  bikeDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  garageName: {
    ...typography.small,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  garageSpeed: {
    fontSize: 10,
    color: colors.accentCyan,
  },
  controls: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  steerBtn: {
    flex: 1,
    height: 62,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nitroBtn: {
    paddingHorizontal: 18,
    height: 62,
    borderRadius: radius.lg,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  nitroBtnActive: {
    backgroundColor: colors.accentAmber,
  },
  nitroBtnDisabled: {
    backgroundColor: colors.surfaceCard,
    opacity: 0.5,
  },
  nitroBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.white,
  },
});
