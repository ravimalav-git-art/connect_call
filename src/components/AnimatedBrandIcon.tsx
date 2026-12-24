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
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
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
            d="M42.5 38.2c-1.7 0-3.3-.3-4.9-.8-.5-.2-1.1 0-1.4.3l-3.1 3.1c-4.4-2.2-8-5.8-10.2-10.2l3.1-3.1c.4-.4.5-.9.3-1.4-.5-1.6-.8-3.2-.8-4.9 0-.9-.7-1.6-1.6-1.6H19c-.9 0-1.6.7-1.6 1.6 0 13.9 11.3 25.2 25.2 25.2.9 0 1.6-.7 1.6-1.6v-4.9c0-.9-.7-1.7-1.7-1.7z"
            fill="#FFFFFF"
          />
          <Path
            d="M36 18.5c5.2.6 9.3 4.7 9.9 9.9"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M36 24c2.4.5 4.2 2.3 4.7 4.7"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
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
