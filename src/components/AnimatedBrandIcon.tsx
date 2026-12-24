import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme/theme';

interface AnimatedBrandIconProps {
  size?: number;
  animate?: boolean;
}

export const AnimatedBrandIcon: React.FC<AnimatedBrandIconProps> = ({
  size = 44,
  animate = true,
}) => {
  const pulse = useSharedValue(1);
  const floatY = useSharedValue(0);

  useEffect(() => {
    if (!animate) {
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.12, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    floatY.value = withRepeat(
      withSequence(
        withTiming(-2.5, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
        withTiming(2.5, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [animate, pulse, floatY]);

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Animated.View
        style={[
          styles.glowRing,
          {
            width: size,
            height: size,
            borderRadius: size * 0.3,
          },
          glowStyle,
        ]}
      />
      <Animated.View style={iconStyle}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id="ccGrad" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0%" stopColor={colors.primary} />
              <Stop offset="55%" stopColor="#00D9B5" />
              <Stop offset="100%" stopColor={colors.accentCyan} />
            </LinearGradient>
          </Defs>
          <Rect x="4" y="4" width="56" height="56" rx="17" fill="url(#ccGrad)" />
          <Path
            d="M20 46V18L44 46V18"
            stroke="#FFFFFF"
            strokeWidth="6.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Circle cx="20" cy="46" r="5.4" fill="#FFFFFF" />
          <Circle cx="44" cy="18" r="5.4" fill="#FFFFFF" />
          <Circle cx="20" cy="46" r="2.4" fill={colors.background} />
          <Circle cx="44" cy="18" r="2.4" fill={colors.background} />
        </Svg>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowRing: {
    position: 'absolute',
    backgroundColor: 'rgba(56, 189, 248, 0.24)',
  },
});
