import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  CloudSun,
  Footprints,
  Home,
  MessageSquare,
  Users,
} from 'lucide-react-native';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AudioCallScreen } from '../screens/AudioCallScreen';
import { BikeRaceScreen } from '../screens/BikeRaceScreen';
import { CarRaceScreen } from '../screens/CarRaceScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { ChatsScreen } from '../screens/ChatsScreen';
import { ContactsScreen } from '../screens/ContactsScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { IncomingCallScreen } from '../screens/IncomingCallScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { OtpVerificationScreen } from '../screens/OtpVerificationScreen';
import { PedometerScreen } from '../screens/PedometerScreen';
import { PhotoGalleryScreen } from '../screens/PhotoGalleryScreen';
import { ProfileSetupScreen } from '../screens/ProfileSetupScreen';
import { RecentCallsScreen } from '../screens/RecentCallsScreen';
import { SearchUsersScreen } from '../screens/SearchUsersScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SnakeGameScreen } from '../screens/SnakeGameScreen';
import { SplashScreen } from '../screens/SplashScreen';
import { UserProfileScreen } from '../screens/UserProfileScreen';
import { VideoCallScreen } from '../screens/VideoCallScreen';
import { WeatherScreen } from '../screens/WeatherScreen';
import { colors, fontFamilies, spacing } from '../theme/theme';
import type { MainTabParamList, RootStackParamList } from '../types/navigation';
import { flushQueuedNavigation, navigationRef } from './navigationRef';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const ConnectCallTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.textPrimary,
    border: colors.border,
    notification: colors.primaryLight,
  },
};

const renderHomeIcon = ({ color, size }: { color: string; size: number }) => (
  <Home size={size - 1} color={color} />
);
const renderChatsIcon = ({ color, size }: { color: string; size: number }) => (
  <MessageSquare size={size - 1} color={color} />
);
const renderContactsIcon = ({ color, size }: { color: string; size: number }) => (
  <Users size={size - 1} color={color} />
);
const renderPedometerIcon = ({ color, size }: { color: string; size: number }) => (
  <Footprints size={size - 1} color={color} />
);
const renderWeatherIcon = ({ color, size }: { color: string; size: number }) => (
  <CloudSun size={size - 1} color={color} />
);

const MainTabs: React.FC = () => {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.borderBright,
          borderTopWidth: 1,
          height: 68 + insets.bottom,
          paddingBottom: 9 + insets.bottom,
          paddingTop: 7,
          elevation: 16,
        },
        tabBarActiveTintColor: colors.primaryGlow,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: {
          fontFamily: fontFamilies.heading,
          fontSize: 10.5,
          fontWeight: '600',
        },
      }}>
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: renderHomeIcon,
        }}
      />
      <Tab.Screen
        name="Chats"
        component={ChatsScreen}
        options={{
          tabBarLabel: 'Chats',
          tabBarIcon: renderChatsIcon,
        }}
      />
      <Tab.Screen
        name="Contacts"
        component={ContactsScreen}
        options={{
          tabBarLabel: 'Contacts',
          tabBarIcon: renderContactsIcon,
        }}
      />
      <Tab.Screen
        name="Pedometer"
        component={PedometerScreen}
        options={{
          tabBarLabel: 'Steps',
          tabBarIcon: renderPedometerIcon,
        }}
      />
      <Tab.Screen
        name="Weather"
        component={WeatherScreen}
        options={{
          tabBarLabel: 'Weather',
          tabBarIcon: renderWeatherIcon,
        }}
      />
    </Tab.Navigator>
  );
};

export const RootNavigator: React.FC = () => {
  const insets = useSafeAreaInsets();
  // The app draws behind the phone's status and navigation bars, so keep content clear of them.
  // Screen headers already have some space above them.
  const top = Math.max(0, insets.top - spacing.md);
  const fullScreen = { contentStyle: { backgroundColor: colors.background } };

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={ConnectCallTheme}
      onReady={flushQueuedNavigation}>
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: {
            backgroundColor: colors.surface,
            paddingTop: top,
            paddingBottom: insets.bottom,
          },
        }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="OtpVerification" component={OtpVerificationScreen} />
        <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ contentStyle: { backgroundColor: colors.surface, paddingTop: top } }}
        />
        <Stack.Screen name="RecentCalls" component={RecentCallsScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="PhotoGallery" component={PhotoGalleryScreen} />
        <Stack.Screen name="SearchUsers" component={SearchUsersScreen} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen
          name="SnakeGame"
          component={SnakeGameScreen}
          options={{ ...fullScreen, gestureEnabled: false }}
        />
        <Stack.Screen
          name="BikeRace"
          component={BikeRaceScreen}
          options={{ ...fullScreen, gestureEnabled: false }}
        />
        <Stack.Screen
          name="CarRace"
          component={CarRaceScreen}
          options={{ ...fullScreen, gestureEnabled: false }}
        />
        <Stack.Screen name="UserProfile" component={UserProfileScreen} />
        <Stack.Screen
          name="IncomingCall"
          component={IncomingCallScreen}
          options={{ animation: 'fade', gestureEnabled: false }}
        />
        <Stack.Screen
          name="AudioCall"
          component={AudioCallScreen}
          options={{ animation: 'fade', gestureEnabled: false }}
        />
        <Stack.Screen
          name="VideoCall"
          component={VideoCallScreen}
          options={{ ...fullScreen, animation: 'fade', gestureEnabled: false }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
};
