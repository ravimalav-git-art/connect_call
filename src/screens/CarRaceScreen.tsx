import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronLeft, ChevronRight, Heart, Zap } from 'lucide-react-native';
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
import { RaceCar } from '../components/RaceCar';
import {
  CAR_MODELS,
  type CarRaceState,
  carRaceScore,
  createCarRace,
  PICKUP_HEIGHT,
  PLAYER_Y,
  RACE_CAR_HEIGHT,
  RACE_LANES,
  START_LIVES,
  steerCar,
  stepCarRace,
} from '../games/carRace';
import { useBestScore } from '../games/useBestScore';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'CarRace'>;

const CAR_KEY = 'connectcall_race_car_v1';
const DASHES = [0, 1, 2, 3, 4];
const DASH_SPACING = 0.25;
const LANE_LINES = Array.from({ length: RACE_LANES - 1 }, (_, i) => i + 1);
const LIVES = Array.from({ length: START_LIVES }, (_, i) => i);

export const CarRaceScreen: React.FC<Props> = ({ navigation }) => {
  const isFocused = useIsFocused();
  const [race, setRace] = useState<CarRaceState>(createCarRace);
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [best, submitScore] = useBestScore('car');
  const [road, setRoad] = useState({ width: 0, height: 0 });
  const [myCar, setMyCar] = useState(CAR_MODELS[0]);
  const raceRef = useRef(race);

  const update = (next: CarRaceState) => {
    raceRef.current = next;
    setRace(next);
  };

  const steer = (delta: -1 | 1) => update(steerCar(raceRef.current, delta));

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18,
      onPanResponderRelease: (_, g) => steer(g.dx > 0 ? 1 : -1),
    }),
  ).current;

  useEffect(() => {
    AsyncStorage.getItem(CAR_KEY)
      .then(id => setMyCar(current => CAR_MODELS.find(car => car.id === id) ?? current))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (phase !== 'playing') {
      return;
    }
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now: number) {
      const next = stepCarRace(raceRef.current, last === null ? 0 : (now - last) / 1000);
      last = now;
      update(next);
      if (next.over) {
        setPhase('over');
        submitScore(carRaceScore(next));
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
      update(createCarRace());
    }
    setPhase('playing');
  };

  const chooseCar = (car: (typeof CAR_MODELS)[number]) => {
    setMyCar(car);
    AsyncStorage.setItem(CAR_KEY, car.id).catch(() => {});
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setRoad({ width: Math.min(width, height * 0.8), height });
  };

  const laneWidth = road.width / RACE_LANES;
  const place = (lane: number, y: number, height: number, widthRatio: number) => ({
    left: laneWidth * (lane + (1 - widthRatio) / 2),
    top: (y - height / 2) * road.height,
    width: laneWidth * widthRatio,
    height: height * road.height,
  });
  const dashTop = (i: number) =>
    ((race.distance % DASH_SPACING) + (i - 1) * DASH_SPACING) * road.height;

  // Blinks while cars do no harm; steady during nitro, which has its flame
  const faded = race.safe > 0 && race.nitro === 0 && Math.floor(race.safe * 8) % 2 === 0;
  const choosing = phase === 'ready' || phase === 'over';

  return (
    <GameLayout
      title="Car Race"
      hint={
        'Pick your car below. Swipe or tap left and right to overtake the traffic. ' +
        'Collect coins, and grab nitro to race through everything!'
      }
      phase={phase}
      score={carRaceScore(race)}
      best={best}
      onBack={() => navigation.goBack()}
      onPlay={handlePlay}
      onPause={() => setPhase('paused')}
      controls={
        choosing ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.garage}
            contentContainerStyle={styles.garageContent}>
            {CAR_MODELS.map(car => (
              <TouchableOpacity
                key={car.id}
                onPress={() => chooseCar(car)}
                style={[styles.garageCar, car.id === myCar.id && styles.garageCarActive]}
                accessibilityLabel={car.name}
                accessibilityState={{ selected: car.id === myCar.id }}>
                <View style={styles.garageSprite}>
                  <RaceCar model={car} />
                </View>
                <Text style={styles.garageName} numberOfLines={1}>
                  {car.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.controls}>
            <TouchableOpacity
              onPressIn={() => steer(-1)}
              style={styles.steerBtn}
              accessibilityLabel="Left">
              <ChevronLeft size={40} color={colors.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPressIn={() => steer(1)}
              style={styles.steerBtn}
              accessibilityLabel="Right">
              <ChevronRight size={40} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        )
      }>
      <View style={styles.roadArea} onLayout={handleLayout} {...panResponder.panHandlers}>
        <View style={[styles.road, road]}>
          {DASHES.map(i => (
            <React.Fragment key={i}>
              {LANE_LINES.map(line => (
                <View
                  key={line}
                  style={[
                    styles.dash,
                    {
                      left: laneWidth * line - 1.5,
                      top: dashTop(i),
                      height: road.height * 0.11,
                    },
                  ]}
                />
              ))}
              <View
                style={[styles.kerb, styles.kerbLeft, { top: dashTop(i), height: road.height / 8 }]}
              />
              <View
                style={[
                  styles.kerb,
                  styles.kerbRight,
                  { top: dashTop(i), height: road.height / 8 },
                ]}
              />
            </React.Fragment>
          ))}

          {race.items.map(item =>
            item.kind === 'car' ? (
              <View
                key={item.id}
                style={[styles.item, place(item.lane, item.y, RACE_CAR_HEIGHT, 0.58)]}>
                <RaceCar model={CAR_MODELS[item.model]} />
              </View>
            ) : (
              <View key={item.id} style={[styles.item, place(item.lane, item.y, PICKUP_HEIGHT, 1)]}>
                <View style={[styles.pickup, item.kind === 'nitro' ? styles.nitro : styles.coin]}>
                  {item.kind === 'nitro' && <Zap size={14} color={colors.white} />}
                </View>
              </View>
            ),
          )}

          {race.nitro > 0 && (
            <View
              style={[
                styles.flame,
                place(race.x, PLAYER_Y + RACE_CAR_HEIGHT / 2 + 0.025, 0.06, 0.24),
              ]}
            />
          )}
          <View
            style={[
              styles.item,
              place(race.x, PLAYER_Y, RACE_CAR_HEIGHT, 0.58),
              faded && styles.faded,
            ]}>
            <RaceCar model={myCar} />
          </View>

          <View style={styles.hud} pointerEvents="none">
            <View style={styles.lives}>
              {LIVES.map(i => (
                <Heart
                  key={i}
                  size={16}
                  color={colors.danger}
                  fill={i < race.lives ? colors.danger : 'none'}
                />
              ))}
            </View>
            <Text style={styles.hudText}>
              {race.nitro > 0 ? `NITRO ${Math.ceil(race.nitro)}` : `Overtakes ${race.overtakes}`}
            </Text>
          </View>
        </View>
      </View>
    </GameLayout>
  );
};

const styles = StyleSheet.create({
  roadArea: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
  },
  road: {
    backgroundColor: '#1B2530',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  dash: {
    position: 'absolute',
    width: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(241, 245, 249, 0.4)',
  },
  kerb: {
    position: 'absolute',
    width: 5,
    backgroundColor: colors.danger,
  },
  kerbLeft: {
    left: 0,
  },
  kerbRight: {
    right: 0,
  },
  item: {
    position: 'absolute',
    alignItems: 'center',
  },
  faded: {
    opacity: 0.35,
  },
  pickup: {
    height: '100%',
    aspectRatio: 1,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coin: {
    backgroundColor: colors.accentAmber,
    borderColor: colors.warning,
  },
  nitro: {
    backgroundColor: '#0284C7',
    borderColor: colors.accentCyan,
  },
  flame: {
    position: 'absolute',
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
    backgroundColor: colors.accentCyan,
  },
  hud: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lives: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(6, 11, 16, 0.7)',
    gap: spacing.xs,
  },
  hudText: {
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(6, 11, 16, 0.7)',
    ...typography.subHeading,
    color: colors.textPrimary,
  },
  // Same height as the steering buttons, so the road does not resize on start
  garage: {
    alignSelf: 'stretch',
    height: 92,
    flexGrow: 0,
  },
  garageContent: {
    gap: spacing.sm,
  },
  garageCar: {
    width: 76,
    height: 92,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  garageCarActive: {
    borderColor: colors.primaryGlow,
    backgroundColor: colors.primaryMuted,
  },
  garageSprite: {
    width: 29,
    height: 56,
  },
  garageName: {
    ...typography.small,
    color: colors.textPrimary,
  },
  controls: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: spacing.lg,
  },
  steerBtn: {
    flex: 1,
    height: 92,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
