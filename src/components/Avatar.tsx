import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/theme';
import { getInitials } from '../utils/phone';

interface AvatarProps {
  name: string;
  photoURL?: string | null;
  size?: number;
  isOnline?: boolean;
  showStatusDot?: boolean;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  photoURL,
  size = 48,
  isOnline = false,
  showStatusDot = false,
}) => {
  const fontSize = Math.max(14, Math.round(size * 0.36));
  const dotSize = Math.max(10, Math.round(size * 0.24));

  return (
    <View style={[styles.wrapper, { width: size, height: size }]}>
      {photoURL ? (
        <Image
          source={{ uri: photoURL }}
          style={[styles.image, { width: size, height: size, borderRadius: size / 2 }]}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            { width: size, height: size, borderRadius: size / 2 },
          ]}>
          <Text style={[styles.initials, { fontSize }]}>{getInitials(name)}</Text>
        </View>
      )}
      {showStatusDot && (
        <View
          style={[
            styles.statusDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: isOnline ? colors.online : colors.offline,
            },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    resizeMode: 'cover',
    backgroundColor: colors.surfaceElevated,
  },
  fallback: {
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  initials: {
    color: colors.white,
    fontWeight: '700',
  },
  statusDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: colors.background,
  },
});
