import { ArrowLeft, Pause, Play } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '../theme/theme';

export type GamePhase = 'ready' | 'playing' | 'paused' | 'over';

interface GameLayoutProps {
  title: string;
  hint: string;
  phase: GamePhase;
  score: number;
  best: number;
  onBack: () => void;
  /** Start, resume or play again, depending on the phase. */
  onPlay: () => void;
  onPause: () => void;
  controls: React.ReactNode;
  children: React.ReactNode;
}

/** Shared frame of the games: header, scores, start / pause / game-over panel, controls. */
export const GameLayout: React.FC<GameLayoutProps> = props => {
  const { title, hint, phase, score, best, onBack, onPlay, onPause, controls, children } = props;
  const insets = useSafeAreaInsets();
  const heading = { ready: title, paused: 'Paused', over: 'Game Over', playing: '' }[phase];
  const button = { ready: 'Start', paused: 'Resume', over: 'Play Again', playing: '' }[phase];

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md },
      ]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.iconBtn} accessibilityLabel="Back">
          <ArrowLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>{title}</Text>
        <TouchableOpacity
          onPress={phase === 'playing' ? onPause : onPlay}
          style={styles.iconBtn}
          accessibilityLabel={phase === 'playing' ? 'Pause' : 'Play'}>
          {phase === 'playing' ? (
            <Pause size={18} color={colors.textPrimary} />
          ) : (
            <Play size={18} color={colors.primaryGlow} />
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.scores}>
        <Text style={styles.score}>Score {score}</Text>
        <Text style={styles.best}>Best {best}</Text>
      </View>

      <View style={styles.stage}>
        {children}
        {phase !== 'playing' && (
          <View style={styles.overlay}>
            <Text style={styles.heading}>{heading}</Text>
            <Text style={styles.hint}>{phase === 'over' ? `Your score: ${score}` : hint}</Text>
            <TouchableOpacity onPress={onPlay} style={styles.playBtn}>
              <Text style={styles.playText}>{button}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.controls}>{controls}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  scores: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: spacing.sm,
  },
  score: {
    ...typography.h3,
    color: colors.primaryGlow,
  },
  best: {
    ...typography.h3,
    color: colors.textSecondary,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(6, 11, 16, 0.78)',
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  heading: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  hint: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  playBtn: {
    marginTop: spacing.xl,
    height: 50,
    paddingHorizontal: spacing.xxl,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playText: {
    ...typography.h3,
    color: colors.white,
  },
  controls: {
    marginTop: spacing.md,
    alignItems: 'center',
  },
});
