import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { AnimatedBrandIcon } from '../components/AnimatedBrandIcon';
import { useAuth } from '../context/AuthContext';
import { askLocationOnFirstRun } from '../services/weatherService';
import { colors, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export const SplashScreen: React.FC<Props> = ({ navigation }) => {
  const { firebaseUser, profile, initializing } = useAuth();

  useEffect(() => {
    if (initializing) {
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      await askLocationOnFirstRun();
      if (!active) {
        return;
      }
      if (!firebaseUser) {
        navigation.replace('Login');
      } else if (!profile) {
        navigation.replace('ProfileSetup', {
          phoneNumber: firebaseUser.phoneNumber ?? '',
        });
      } else {
        navigation.replace('MainTabs');
      }
    }, 650);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [firebaseUser, profile, initializing, navigation]);

  return (
    <View style={styles.container}>
      <Animated.View entering={ZoomIn.duration(500)}>
        <AnimatedBrandIcon size={102} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(180).duration(500)} style={styles.titleBlock}>
        <Text style={styles.title}>NEXORA</Text>
        <Text style={styles.subtitle}>
          HD Calling • Screen Share • Chat • Steps • Weather
        </Text>
      </Animated.View>

      <ActivityIndicator
        size="small"
        color={colors.primaryGlow}
        style={styles.loader}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  titleBlock: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  title: {
    ...typography.bigHeading,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.description,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  loader: {
    marginTop: spacing.xxl,
  },
});
