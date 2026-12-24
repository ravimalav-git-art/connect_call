import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme/theme';
import { pipBounds, snapPip } from '../utils/pip';

/** Small video window that can be dragged anywhere; on release it slides to the nearer side. */
export const DraggablePip: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const insets = useSafeAreaInsets();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const bounds = useMemo(
    () => pipBounds(area.width, area.height, insets.top, insets.bottom),
    [area, insets.top, insets.bottom],
  );
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // Start at the bottom right, and return there if the screen size changes
  useEffect(() => {
    x.value = bounds.maxX;
    y.value = bounds.maxY;
  }, [bounds, x, y]);

  const pan = Gesture.Pan()
    .onStart(() => {
      startX.value = x.value;
      startY.value = y.value;
    })
    .onUpdate(e => {
      x.value = startX.value + e.translationX;
      y.value = startY.value + e.translationY;
    })
    .onFinalize(() => {
      const target = snapPip(x.value, y.value, bounds);
      x.value = withSpring(target.x, SPRING);
      y.value = withSpring(target.y, SPRING);
    });

  const position = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        setArea({ width, height });
      }}>
      {area.width > 0 && (
        <GestureDetector gesture={pan}>
          <Animated.View style={[styles.pip, position]}>{children}</Animated.View>
        </GestureDetector>
      )}
    </View>
  );
};

const SPRING = { damping: 20, stiffness: 200 };

const styles = StyleSheet.create({
  pip: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 112,
    height: 158,
    // Android cannot round the video itself, so a larger radius would show its corners
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    elevation: spacing.sm,
  },
});
