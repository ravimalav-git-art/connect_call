import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../theme/theme';

interface PulseRingProps {
  size?: number;
  color?: string;
  active?: boolean;
  children?: React.ReactNode;
}

const RingWave: React.FC<{ size: number; color: string; delay: number }> = ({
  size,
  color,
  delay,
}) => {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, { duration: 2200, easing: Easing.out(Easing.ease) }),
        -1,
        false,
      ),
    );
  }, [delay, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + progress.value * 0.7 }],
    opacity: (1 - progress.value) * 0.45,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
        },
        animatedStyle,
      ]}
    />
  );
};

export const PulseRing: React.FC<PulseRingProps> = ({
  size = 132,
  color = colors.primaryLight,
  active = true,
  children,
}) => {
  return (
    <View style={[styles.container, { width: size * 1.75, height: size * 1.75 }]}>
      {active && (
        <>
          <RingWave size={size} color={color} delay={0} />
          <RingWave size={size} color={color} delay={750} />
        </>
      )}
      <View style={styles.center}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2.5,
  },
  center: {
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
