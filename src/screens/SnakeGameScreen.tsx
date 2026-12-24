import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react-native';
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
  createSnakeGame,
  type Direction,
  isOpposite,
  SNAKE_COLS,
  SNAKE_ROWS,
  snakeStepMs,
  stepSnake,
} from '../games/snake';
import { useBestScore } from '../games/useBestScore';
import { colors, radius, spacing } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'SnakeGame'>;

const SWIPE_DISTANCE = 18;

export const SnakeGameScreen: React.FC<Props> = ({ navigation }) => {
  const isFocused = useIsFocused();
  const [game, setGame] = useState(() => createSnakeGame());
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [best, submitScore] = useBestScore('snake');
  const [cell, setCell] = useState(0);

  const gameRef = useRef(game);
  // Up to two quick turns are remembered, so a fast U-turn is not lost
  const turnsRef = useRef<Direction[]>([]);

  const turn = (direction: Direction) => {
    const turns = turnsRef.current;
    const last = turns[turns.length - 1] ?? gameRef.current.direction;
    if (turns.length < 2 && direction !== last && !isOpposite(direction, last)) {
      turns.push(direction);
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > SWIPE_DISTANCE || Math.abs(g.dy) > SWIPE_DISTANCE,
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > Math.abs(g.dy)) {
          turn(g.dx > 0 ? 'right' : 'left');
        } else {
          turn(g.dy > 0 ? 'down' : 'up');
        }
      },
    }),
  ).current;

  const stepMs = snakeStepMs(game.score);
  useEffect(() => {
    if (phase !== 'playing') {
      return;
    }
    const timer = setInterval(() => {
      const next = stepSnake(gameRef.current, turnsRef.current.shift());
      gameRef.current = next;
      setGame(next);
      if (next.over) {
        setPhase('over');
        submitScore(next.score);
      }
    }, stepMs);
    return () => clearInterval(timer);
  }, [phase, stepMs, submitScore]);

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
      const fresh = createSnakeGame();
      gameRef.current = fresh;
      turnsRef.current = [];
      setGame(fresh);
    }
    setPhase('playing');
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setCell(Math.floor(Math.min(width / SNAKE_COLS, height / SNAKE_ROWS)));
  };

  const place = (x: number, y: number) => ({
    left: x * cell,
    top: y * cell,
    width: cell,
    height: cell,
  });

  return (
    <GameLayout
      title="Snake"
      hint="Swipe or use the arrows. Eat the food, avoid the walls and yourself."
      phase={phase}
      score={game.score}
      best={best}
      onBack={() => navigation.goBack()}
      onPlay={handlePlay}
      onPause={() => setPhase('paused')}
      controls={
        <View style={styles.pad}>
          <TouchableOpacity
            onPressIn={() => turn('up')}
            style={styles.padBtn}
            accessibilityLabel="Up">
            <ChevronUp size={28} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.padRow}>
            <TouchableOpacity
              onPressIn={() => turn('left')}
              style={styles.padBtn}
              accessibilityLabel="Left">
              <ChevronLeft size={28} color={colors.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPressIn={() => turn('down')}
              style={styles.padBtn}
              accessibilityLabel="Down">
              <ChevronDown size={28} color={colors.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPressIn={() => turn('right')}
              style={styles.padBtn}
              accessibilityLabel="Right">
              <ChevronRight size={28} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>
      }>
      <View style={styles.boardArea} onLayout={handleLayout} {...panResponder.panHandlers}>
        {cell > 0 && (
          <View style={[styles.board, { width: cell * SNAKE_COLS, height: cell * SNAKE_ROWS }]}>
            {game.food && (
              <View style={[styles.cell, place(game.food.x, game.food.y)]}>
                <View style={styles.food} />
              </View>
            )}
            {game.snake.map((part, i) => (
              <View key={i} style={[styles.cell, place(part.x, part.y)]}>
                <View style={[styles.body, i === 0 && styles.head]} />
              </View>
            ))}
          </View>
        )}
      </View>
    </GameLayout>
  );
};

const styles = StyleSheet.create({
  boardArea: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  board: {
    backgroundColor: colors.surface,
    // An outline keeps the cells aligned; a border would shrink the board
    outlineWidth: 2,
    outlineColor: colors.border,
    outlineStyle: 'solid',
  },
  cell: {
    position: 'absolute',
    padding: 1,
  },
  body: {
    flex: 1,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  head: {
    backgroundColor: colors.primaryGlow,
  },
  food: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: colors.danger,
  },
  pad: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  padRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  padBtn: {
    width: 64,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
