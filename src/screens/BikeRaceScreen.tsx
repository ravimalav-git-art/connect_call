import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  type LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { GameLayout, type GamePhase } from '../components/GameLayout';
import {
  BIKE_HEIGHT,
  BIKE_LANES,
  BIKE_Y,
  type BikeState,
  bikeScore,
  CAR_HEIGHT,
  COIN_HEIGHT,
  createBikeRace,
  steerBike,
  stepBikeRace,
} from '../games/bikeRace';
import { useBestScore } from '../games/useBestScore';
import { colors, radius, spacing } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'BikeRace'>;

const CAR_COLORS = [colors.danger, colors.accentCyan, colors.accentPurple, colors.warning];
const DASHES = [0, 1, 2, 3, 4];
const DASH_SPACING = 0.25;

export const BikeRaceScreen: React.FC<Props> = ({ navigation }) => {
  const isFocused = useIsFocused();
  const [race, setRace] = useState<BikeState>(createBikeRace);
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [best, submitScore] = useBestScore('bike');
  const [road, setRoad] = useState({ width: 0, height: 0 });
  const raceRef = useRef(race);

  const update = (next: BikeState) => {
    raceRef.current = next;
    setRace(next);
  };

  const steer = (delta: -1 | 1) => update(steerBike(raceRef.current, delta));

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18,
      onPanResponderRelease: (_, g) => steer(g.dx > 0 ? 1 : -1),
    }),
  ).current;

  useEffect(() => {
    if (phase !== 'playing') {
      return;
    }
    let last: number | null = null;
    let frame = requestAnimationFrame(function tick(now: number) {
      const next = stepBikeRace(raceRef.current, last === null ? 0 : (now - last) / 1000);
      last = now;
      update(next);
      if (next.over) {
        setPhase('over');
        submitScore(bikeScore(next));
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
      update(createBikeRace());
    }
    setPhase('playing');
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setRoad({ width: Math.min(width, height * 0.75), height });
  };

  const laneWidth = road.width / BIKE_LANES;
  const place = (lane: number, y: number, height: number, widthRatio: number) => ({
    left: laneWidth * (lane + (1 - widthRatio) / 2),
    top: (y - height / 2) * road.height,
    width: laneWidth * widthRatio,
    height: height * road.height,
  });

  return (
    <GameLayout
      title="Bike Race"
      hint="Swipe or tap left and right. Dodge the cars, collect the coins."
      phase={phase}
      score={bikeScore(race)}
      best={best}
      onBack={() => navigation.goBack()}
      onPlay={handlePlay}
      onPause={() => setPhase('paused')}
      controls={
        <View style={styles.controls}>
          <TouchableOpacity
            onPressIn={() => steer(-1)}
            style={styles.steerBtn}
            accessibilityLabel="Left">
            <ChevronLeft size={36} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPressIn={() => steer(1)}
            style={styles.steerBtn}
            accessibilityLabel="Right">
            <ChevronRight size={36} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      }>
      <View style={styles.roadArea} onLayout={handleLayout} {...panResponder.panHandlers}>
        <View style={[styles.road, road]}>
          {[1, 2].map(line =>
            DASHES.map(i => (
              <View
                key={`${line}-${i}`}
                style={[
                  styles.dash,
                  {
                    left: laneWidth * line - 2,
                    top: ((race.distance % DASH_SPACING) + (i - 1) * DASH_SPACING) * road.height,
                    height: road.height * 0.11,
                  },
                ]}
              />
            )),
          )}

          {race.items.map(item =>
            item.kind === 'car' ? (
              <View
                key={item.id}
                style={[
                  styles.car,
                  place(item.lane, item.y, CAR_HEIGHT, 0.56),
                  { backgroundColor: CAR_COLORS[item.color] },
                ]}>
                <View style={styles.carGlass} />
                <View style={styles.carGlass} />
              </View>
            ) : (
              <View key={item.id} style={[styles.coinSlot, place(item.lane, item.y, COIN_HEIGHT, 1)]}>
                <View style={styles.coin} />
              </View>
            ),
          )}

          <View style={[styles.bike, place(race.lane, BIKE_Y, BIKE_HEIGHT, 0.4)]}>
            <View style={styles.wheel} />
            <View style={styles.handlebar} />
            <View style={styles.rider}>
              <View style={styles.helmet} />
            </View>
            <View style={styles.wheel} />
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
    width: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(241, 245, 249, 0.45)',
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
    backgroundColor: 'rgba(6, 11, 16, 0.65)',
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
  bike: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wheel: {
    width: 8,
    height: '26%',
    borderRadius: 4,
    backgroundColor: colors.black,
    borderWidth: 1,
    borderColor: colors.textMuted,
  },
  handlebar: {
    position: 'absolute',
    top: '24%',
    width: '90%',
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.textSecondary,
  },
  rider: {
    width: '62%',
    height: '44%',
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helmet: {
    height: '70%',
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: colors.primaryGlow,
  },
  controls: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  steerBtn: {
    flex: 1,
    height: 68,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
