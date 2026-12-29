import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AlertTriangle,
  Bike,
  Camera,
  CarFront,
  Clock,
  CloudSun,
  Droplets,
  Flame,
  Footprints,
  History,
  Images,
  LocateFixed,
  MessageSquare,
  Phone,
  PhoneCall,
  Search,
  Settings,
  Shield,
  Users,
  Video,
  Wind,
  Worm,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  FlatList,
  NativeModules,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { AnimatedBrandIcon } from '../components/AnimatedBrandIcon';
import { Avatar } from '../components/Avatar';
import { UserCard } from '../components/UserCard';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import { cloudRelay } from '../services/cloudRelayService';
import {
  type ContactExtraDetails,
  loadAllContactDetails,
} from '../services/contactDetailsService';
import { loadGalleryPhotos } from '../services/galleryService';
import {
  fetchCallHistoryServer,
  fetchChatsServer,
  fetchContactsServer,
  fetchOnlineUsersServer,
  isCloudMode,
  realtimeHub,
} from '../services/localServerService';
import {
  computeStepMetrics,
  getTodayKey,
  loadPedometerState,
} from '../services/pedometerService';
import { requestInitialAppPermissions } from '../services/permissionsService';
import {
  type WeatherForecast,
  describeWeatherCode,
  detectCurrentLocationCity,
  fetchLiveWeather,
  hasLocationPermission,
  isDeviceLocationEnabled,
  loadCachedWeather,
  loadSavedCity,
  requestLocationPermission,
} from '../services/weatherService';
import { colors, fontFamilies, radius, spacing, typography } from '../theme/theme';
import type { CallHistoryItem, ChatThread, Contact, UserProfile } from '../types/models';
import type { MainTabParamList, RootStackParamList } from '../types/navigation';
import { formatPhoneForDisplay, isValidE164Phone, normalizePhoneNumber } from '../utils/phone';

type HomeNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const MINI_RING_SIZE = 58;
const MINI_RING_STROKE = 6;
const MINI_RING_RADIUS = (MINI_RING_SIZE - MINI_RING_STROKE) / 2;
const MINI_RING_CIRC = 2 * Math.PI * MINI_RING_RADIUS;

let askedLocationOnHomeThisSession = false;
let askedCallPermsOnHomeThisSession = false;

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<HomeNavProp>();
  const { profile, serverUrl } = useAuth();
  const { startCall } = useCall();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [detailsMap, setDetailsMap] = useState<Record<string, ContactExtraDetails>>({});
  const [directory, setDirectory] = useState<UserProfile[]>([]);
  const [recentCalls, setRecentCalls] = useState<CallHistoryItem[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [quickDial, setQuickDial] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [todaySteps, setTodaySteps] = useState(0);
  const [stepGoal, setStepGoal] = useState(8000);
  const [photosCount, setPhotosCount] = useState(0);
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [cloudConnected, setCloudConnected] = useState(() => cloudRelay.isConnected());
  const [needsCallWakePerm, setNeedsCallWakePerm] = useState(false);

  useEffect(() => {
    const t = setInterval(() => {
      setNow(new Date());
      setCloudConnected(cloudRelay.isConnected());
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const refresh = useCallback(async () => {
    if (!profile) {
      return;
    }
    if (Platform.OS === 'android') {
      NativeModules.CallBridgeModule?.setActiveUser?.(profile.uid);
      NativeModules.CallBridgeModule?.canUseFullScreenIntent?.()
        .then((ok: boolean) => setNeedsCallWakePerm(!ok))
        .catch(() => {});
      if (!askedCallPermsOnHomeThisSession) {
        askedCallPermsOnHomeThisSession = true;
        Promise.all([
          PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA),
          PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO),
        ])
          .then(([cam, mic]) => {
            if (!cam || !mic) {
              return requestInitialAppPermissions();
            }
            return null;
          })
          .catch(() => {});
      }
    }
    try {
      const [c, meta, d, h, ch, ped, gallery, cachedW, savedCity, gpsOn, locPerm] = await Promise.all([
        fetchContactsServer(profile.uid),
        loadAllContactDetails(),
        fetchOnlineUsersServer(profile.uid),
        fetchCallHistoryServer(profile.uid),
        fetchChatsServer(profile.uid),
        loadPedometerState(),
        loadGalleryPhotos(),
        loadCachedWeather(),
        loadSavedCity(),
        isDeviceLocationEnabled(),
        hasLocationPermission(),
      ]);
      setContacts(c);
      setDetailsMap(meta);
      setDirectory(d);
      setRecentCalls(h.slice(0, 6));
      setChats(ch);
      setTodaySteps(ped.history[getTodayKey()] || 0);
      setStepGoal(ped.dailyGoal);
      setPhotosCount(gallery.length);
      if (cachedW) {
        setWeather(cachedW);
      }
      let perm = locPerm;
      if (!perm && !askedLocationOnHomeThisSession) {
        askedLocationOnHomeThisSession = true;
        perm = await requestLocationPermission().catch(() => false);
      }
      if (gpsOn && perm) {
        detectCurrentLocationCity(false)
          .then(gpsCity => fetchLiveWeather(gpsCity))
          .then(setWeather)
          .catch(() => {
            fetchLiveWeather(savedCity).then(setWeather).catch(() => {});
          });
      } else {
        fetchLiveWeather(savedCity).then(setWeather).catch(() => {});
      }
    } catch {
      // Ignore transient errors
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // Coming back from the location settings must update the weather
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    if (!profile) {
      return;
    }
    return realtimeHub.subscribe(event => {
      if (
        event === 'presence' ||
        event === 'history_updated' ||
        event === 'chat_message' ||
        event === 'messages_read'
      ) {
        refresh();
      }
    });
  }, [profile, refresh]);

  const handleQuickDial = (callType: 'audio' | 'video') => {
    const normalized = normalizePhoneNumber(quickDial);
    if (!isValidE164Phone(normalized)) {
      navigation.navigate('SearchUsers');
      return;
    }
    startCall({
      calleePhone: normalized,
      peerName: formatPhoneForDisplay(normalized),
      peerPhone: normalized,
      peerPhotoURL: null,
      callType,
    });
  };

  const stepMetrics = computeStepMetrics(todaySteps);
  const stepRatio = Math.min(1, todaySteps / Math.max(1, stepGoal));
  const stepPct = Math.round(stepRatio * 100);
  const ringOffset = MINI_RING_CIRC * (1 - stepRatio);

  const weatherDesc = weather
    ? describeWeatherCode(weather.current.weatherCode, weather.current.isDay)
    : null;
  const clockStr = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const dateStr = now.toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const unreadTotal = chats.reduce((acc, c) => acc + c.unreadCount, 0);
  const onlineCount = directory.filter(u => u.isOnline).length;
  const networkModeLabel = isCloudMode(serverUrl)
    ? cloudConnected
      ? 'Global Cloud • Live'
      : 'Global Cloud • Sync'
    : 'Custom Server';

  const quickTiles = [
    {
      key: 'audio',
      label: 'Audio Call',
      sub: 'Dial / Find',
      color: colors.primaryGlow,
      bg: colors.primaryMuted,
      icon: PhoneCall,
      onPress: () => handleQuickDial('audio'),
    },
    {
      key: 'video',
      label: 'Video + Share',
      sub: 'HD Screen',
      color: colors.accentCyan,
      bg: colors.accentCyanMuted,
      icon: Video,
      onPress: () => handleQuickDial('video'),
    },
    {
      key: 'chats',
      label: 'Chats',
      sub: unreadTotal > 0 ? `${unreadTotal} unread` : `${chats.length} active`,
      color: colors.primaryLight,
      bg: colors.primaryMuted,
      icon: MessageSquare,
      onPress: () => navigation.navigate('Chats'),
    },
    {
      key: 'contacts',
      label: 'Contacts',
      sub: `${contacts.length} saved`,
      color: colors.accentPurple,
      bg: colors.accentPurpleMuted,
      icon: Users,
      onPress: () => navigation.navigate('Contacts'),
    },
    {
      key: 'steps',
      label: 'Pedometer',
      sub: `${todaySteps} steps`,
      color: colors.accentAmber,
      bg: colors.accentAmberMuted,
      icon: Footprints,
      onPress: () => navigation.navigate('Pedometer'),
    },
    {
      key: 'weather',
      label: 'Weather',
      sub: weather ? `${Math.round(weather.current.temperature)}°C` : 'Live',
      color: colors.accentCyan,
      bg: colors.accentCyanMuted,
      icon: CloudSun,
      onPress: () => navigation.navigate('Weather'),
    },
    {
      key: 'gallery',
      label: 'Gallery',
      sub: `${photosCount} photos`,
      color: colors.primaryGlow,
      bg: colors.primaryMuted,
      icon: Images,
      onPress: () => navigation.navigate('PhotoGallery'),
    },
    {
      key: 'logs',
      label: 'Call Logs',
      sub: `${recentCalls.length} recent`,
      color: '#FB7185',
      bg: colors.dangerMuted,
      icon: History,
      onPress: () => navigation.navigate('RecentCalls'),
    },
    {
      key: 'snake',
      label: 'Snake Game',
      sub: 'Eat & grow',
      color: colors.primaryLight,
      bg: colors.primaryMuted,
      icon: Worm,
      onPress: () => navigation.navigate('SnakeGame'),
    },
    {
      key: 'bike',
      label: 'Moto Race',
      sub: '6 bikes, nitro',
      color: colors.accentAmber,
      bg: colors.accentAmberMuted,
      icon: Bike,
      onPress: () => navigation.navigate('BikeRace'),
    },
    {
      key: 'car',
      label: 'Car Race',
      sub: '12 cars, nitro',
      color: colors.accentCyan,
      bg: colors.accentCyanMuted,
      icon: CarFront,
      onPress: () => navigation.navigate('CarRace'),
    },
  ];

  return (
    <View style={styles.container}>
      {/* Sleek Glass Header */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <AnimatedBrandIcon size={40} />
          <View>
            <Text style={styles.brand}>NEXORA</Text>
            <View style={styles.networkPill}>
              <View
                style={[
                  styles.netDot,
                  { backgroundColor: cloudConnected ? colors.primaryGlow : colors.accentAmber },
                ]}
              />
              <Text style={styles.statusSub}>{networkModeLabel}</Text>
            </View>
          </View>
        </View>
        <View style={styles.topActions}>
          <TouchableOpacity
            onPress={() => navigation.navigate('PhotoGallery')}
            style={styles.headerBtn}>
            <Camera size={17} color={colors.primaryGlow} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('SearchUsers')}
            style={styles.headerBtn}>
            <Search size={17} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Settings')}
            style={styles.headerBtn}>
            <Settings size={17} color={colors.textPrimary} />
          </TouchableOpacity>
          {profile && (
            <TouchableOpacity
              onPress={() => navigation.navigate('UserProfile', { uid: profile.uid })}>
              <Avatar
                name={profile.displayName}
                photoURL={profile.photoURL}
                size={36}
                isOnline={profile.isOnline}
                showStatusDot
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <FlatList
        data={contacts}
        keyExtractor={item => item.uid}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <>
            {needsCallWakePerm && (
              <TouchableOpacity
                onPress={() => NativeModules.CallBridgeModule?.openFullScreenIntentSettings?.()}
                activeOpacity={0.85}
                style={styles.callPermBanner}>
                <AlertTriangle size={16} color={colors.accentAmber} />
                <Text style={styles.callPermText}>
                  Lockscreen Call Display is off • Tap here to allow Full-Screen Calls
                </Text>
              </TouchableOpacity>
            )}
            {/* Unified Live Telemetry Hero: Clock + Weather + Pedometer Ring */}
            <Animated.View entering={FadeInDown.duration(360)} style={styles.heroCard}>
              <View style={styles.heroClockBar}>
                <View style={styles.clockRow}>
                  <Clock size={14} color={colors.accentCyan} />
                  <Text style={styles.heroClock}>{clockStr}</Text>
                </View>
                <Text style={styles.heroDate}>{dateStr}</Text>
              </View>

              <View style={styles.heroSplit}>
                {/* Weather Panel */}
                <TouchableOpacity
                  onPress={() => navigation.navigate('Weather')}
                  activeOpacity={0.85}
                  style={styles.heroPanel}>
                  <View style={styles.panelHeader}>
                    {weather?.city.isCurrentLocation ? (
                      <LocateFixed size={15} color={colors.primaryGlow} />
                    ) : (
                      <CloudSun size={18} color={colors.accentCyan} />
                    )}
                    <Text style={styles.panelLabel} numberOfLines={1}>
                      {weather ? weather.city.name : 'Cloud Weather'}
                    </Text>
                  </View>
                  <Text style={styles.heroTemp}>
                    {weather ? `${Math.round(weather.current.temperature)}°C` : '--°C'}
                  </Text>
                  <Text style={styles.panelSub} numberOfLines={1}>
                    {weatherDesc ? weatherDesc.label : 'Tap for forecast'}
                  </Text>
                  <View style={styles.microRow}>
                    <Droplets size={11} color={colors.accentCyan} />
                    <Text style={styles.microText}>
                      {weather ? `${weather.current.humidity}%` : '--'}
                    </Text>
                    <Wind size={11} color={colors.textSecondary} />
                    <Text style={styles.microText}>
                      {weather ? `${Math.round(weather.current.windSpeed)} km/h` : '--'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.heroDivider} />

                {/* Pedometer Ring Panel */}
                <TouchableOpacity
                  onPress={() => navigation.navigate('Pedometer')}
                  activeOpacity={0.85}
                  style={[styles.heroPanel, styles.pedPanel]}>
                  <View style={styles.panelHeader}>
                    <Footprints size={18} color={colors.primaryGlow} />
                    <Text style={styles.panelLabel}>Activity</Text>
                  </View>
                  <View style={styles.ringInline}>
                    <View style={styles.ringWrap}>
                      <Svg width={MINI_RING_SIZE} height={MINI_RING_SIZE}>
                        <Circle
                          cx={MINI_RING_SIZE / 2}
                          cy={MINI_RING_SIZE / 2}
                          r={MINI_RING_RADIUS}
                          stroke={colors.surfaceElevated}
                          strokeWidth={MINI_RING_STROKE}
                          fill="none"
                        />
                        <Circle
                          cx={MINI_RING_SIZE / 2}
                          cy={MINI_RING_SIZE / 2}
                          r={MINI_RING_RADIUS}
                          stroke={colors.primaryGlow}
                          strokeWidth={MINI_RING_STROKE}
                          strokeDasharray={`${MINI_RING_CIRC} ${MINI_RING_CIRC}`}
                          strokeDashoffset={ringOffset}
                          strokeLinecap="round"
                          rotation="-90"
                          origin={`${MINI_RING_SIZE / 2}, ${MINI_RING_SIZE / 2}`}
                          fill="none"
                        />
                      </Svg>
                      <Text style={styles.ringPct}>{stepPct}%</Text>
                    </View>
                    <View style={styles.pedNums}>
                      <Text style={styles.pedCount}>{todaySteps.toLocaleString()}</Text>
                      <Text style={styles.panelSub}>of {stepGoal}</Text>
                      <View style={styles.microRow}>
                        <Flame size={11} color={colors.accentAmber} />
                        <Text style={styles.microText}>
                          {stepMetrics.calories} kcal • {stepMetrics.distanceKm} km
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>
            </Animated.View>

            {/* All-in-One Command Hub Grid (Everything Visible At Once) */}
            <Animated.View entering={FadeInDown.delay(70).duration(360)} style={styles.hubSection}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>All Features Hub</Text>
                <Text style={styles.hubHint}>{onlineCount} online</Text>
              </View>
              <View style={styles.hubGrid}>
                {quickTiles.map(tile => {
                  const Icon = tile.icon;
                  return (
                    <TouchableOpacity
                      key={tile.key}
                      onPress={tile.onPress}
                      activeOpacity={0.82}
                      style={styles.hubTile}>
                      <View style={[styles.hubIconBox, { backgroundColor: tile.bg }]}>
                        <Icon size={20} color={tile.color} />
                      </View>
                      <Text style={styles.hubLabel} numberOfLines={1}>
                        {tile.label}
                      </Text>
                      <Text style={styles.hubSub} numberOfLines={1}>
                        {tile.sub}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Animated.View>

            {/* Instant Smart Dialer */}
            <View style={styles.quickCard}>
              <View style={styles.quickHeader}>
                <Shield size={15} color={colors.primaryGlow} />
                <Text style={styles.quickTitle}>Instant Dial (Any Mobile Number)</Text>
              </View>
              <View style={styles.quickRow}>
                <TextInput
                  value={quickDial}
                  onChangeText={setQuickDial}
                  placeholder="+91 98765 43210"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="phone-pad"
                  style={styles.quickInput}
                />
                <TouchableOpacity
                  onPress={() => handleQuickDial('audio')}
                  style={styles.callPill}>
                  <Phone size={18} color={colors.white} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleQuickDial('video')}
                  style={[styles.callPill, styles.videoPill]}>
                  <Video size={18} color={colors.white} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Recent Chats Preview */}
            {chats.length > 0 && (
              <View style={styles.previewSection}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Recent Chats</Text>
                  <TouchableOpacity onPress={() => navigation.navigate('Chats')}>
                    <Text style={styles.sectionLink}>See All</Text>
                  </TouchableOpacity>
                </View>
                {chats.slice(0, 2).map(ch => (
                  <TouchableOpacity
                    key={ch.chatKey}
                    onPress={() =>
                      navigation.navigate('Chat', {
                        peer: {
                          uid: ch.peer.uid,
                          displayName: ch.peer.displayName,
                          phoneNumber: ch.peer.phoneNumber,
                          photoURL: ch.peer.photoURL,
                          isOnline: ch.peer.isOnline,
                          lastSeen: ch.peer.lastSeen,
                        },
                      })
                    }
                    style={styles.chatMiniCard}>
                    <Avatar
                      name={ch.peer.displayName}
                      photoURL={ch.peer.photoURL}
                      size={40}
                      isOnline={ch.peer.isOnline}
                      showStatusDot
                    />
                    <View style={styles.chatMiniBody}>
                      <Text style={styles.chatMiniName} numberOfLines={1}>
                        {ch.peer.displayName}
                      </Text>
                      <Text style={styles.chatMiniMsg} numberOfLines={1}>
                        {ch.lastMessage.text}
                      </Text>
                    </View>
                    {ch.unreadCount > 0 && (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>{ch.unreadCount}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Saved Contacts</Text>
              <TouchableOpacity onPress={() => navigation.navigate('SearchUsers')}>
                <Text style={styles.sectionLink}>+ Find / Add</Text>
              </TouchableOpacity>
            </View>
          </>
        }
        renderItem={({ item }) => {
          const meta = detailsMap[item.uid];
          const subtitle =
            meta?.jobTitle && meta?.company
              ? `${meta.jobTitle} • ${meta.company}`
              : meta?.company || meta?.jobTitle || undefined;
          return (
            <UserCard
              name={item.displayName}
              phoneNumber={item.phoneNumber}
              photoURL={item.photoURL}
              isOnline={item.isOnline}
              lastSeen={item.lastSeen}
              subtitle={subtitle}
              onPress={() => navigation.navigate('UserProfile', { uid: item.uid })}
              onChat={() =>
                navigation.navigate('Chat', {
                  peer: {
                    uid: item.uid,
                    displayName: item.displayName,
                    phoneNumber: item.phoneNumber,
                    photoURL: item.photoURL,
                    isOnline: item.isOnline,
                    lastSeen: item.lastSeen,
                  },
                })
              }
              onAudioCall={() =>
                startCall({
                  calleeUid: item.uid,
                  peerName: item.displayName,
                  peerPhone: item.phoneNumber,
                  peerPhotoURL: item.photoURL,
                  callType: 'audio',
                })
              }
              onVideoCall={() =>
                startCall({
                  calleeUid: item.uid,
                  peerName: item.displayName,
                  peerPhone: item.phoneNumber,
                  peerPhotoURL: item.photoURL,
                  callType: 'video',
                })
              }
            />
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Users size={30} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Saved Contacts Yet</Text>
            <Text style={styles.emptySub}>
              Dial any number above or tap a person below to view pro details, chat, or call.
            </Text>
          </View>
        }
        ListFooterComponent={
          directory.length > 0 ? (
            <View style={styles.dirWrap}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Active Cloud Directory</Text>
              </View>
              {directory.map(u => (
                <UserCard
                  key={u.uid}
                  name={u.displayName}
                  phoneNumber={u.phoneNumber}
                  photoURL={u.photoURL}
                  isOnline={u.isOnline}
                  lastSeen={u.lastSeen}
                  onPress={() => navigation.navigate('UserProfile', { uid: u.uid })}
                  onChat={() =>
                    navigation.navigate('Chat', {
                      peer: {
                        uid: u.uid,
                        displayName: u.displayName,
                        phoneNumber: u.phoneNumber,
                        photoURL: u.photoURL,
                        isOnline: u.isOnline,
                        lastSeen: u.lastSeen,
                      },
                    })
                  }
                  onAudioCall={() =>
                    startCall({
                      calleeUid: u.uid,
                      peerName: u.displayName,
                      peerPhone: u.phoneNumber,
                      peerPhotoURL: u.photoURL,
                      callType: 'audio',
                    })
                  }
                  onVideoCall={() =>
                    startCall({
                      calleeUid: u.uid,
                      peerName: u.displayName,
                      peerPhone: u.phoneNumber,
                      peerPhotoURL: u.photoURL,
                      callType: 'video',
                    })
                  }
                />
              ))}
            </View>
          ) : undefined
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brand: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  networkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  netDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusSub: {
    ...typography.small,
    color: colors.textSecondary,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  callPermBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.accentAmberMuted,
    borderColor: colors.accentAmber,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  callPermText: {
    ...typography.small,
    color: colors.accentAmber,
    fontWeight: '700',
    flex: 1,
  },
  heroCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderBright,
    marginBottom: spacing.md,
  },
  heroClockBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.sm,
    marginBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  clockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroClock: {
    fontFamily: fontFamilies.mono,
    fontSize: 13,
    fontWeight: '700',
    color: colors.accentCyan,
  },
  heroDate: {
    ...typography.small,
    color: colors.textSecondary,
  },
  heroSplit: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  heroPanel: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  pedPanel: {
    paddingRight: 0,
    paddingLeft: spacing.sm,
  },
  heroDivider: {
    width: 1,
    backgroundColor: colors.border,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  panelLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  heroTemp: {
    ...typography.h1,
    color: colors.textPrimary,
    marginTop: 4,
  },
  panelSub: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: 1,
  },
  microRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  microText: {
    fontSize: 10.5,
    color: colors.textMuted,
    marginRight: 4,
  },
  ringInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  ringWrap: {
    width: MINI_RING_SIZE,
    height: MINI_RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPct: {
    position: 'absolute',
    fontFamily: fontFamilies.mono,
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryGlow,
  },
  pedNums: {
    flex: 1,
  },
  pedCount: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  hubSection: {
    marginBottom: spacing.md,
  },
  hubHint: {
    ...typography.small,
    color: colors.primaryGlow,
    fontWeight: '700',
  },
  hubGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  hubTile: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  hubIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  hubLabel: {
    fontFamily: fontFamilies.heading,
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  hubSub: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 1,
  },
  quickCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  quickHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.sm,
  },
  quickTitle: {
    ...typography.subHeading,
    color: colors.textPrimary,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickInput: {
    flex: 1,
    height: 46,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  callPill: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPill: {
    backgroundColor: '#0284C7',
  },
  previewSection: {
    marginBottom: spacing.md,
  },
  chatMiniCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.sm,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  chatMiniBody: {
    flex: 1,
  },
  chatMiniName: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  chatMiniMsg: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.white,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  sectionLink: {
    ...typography.bodyMedium,
    color: colors.primaryGlow,
  },
  emptyCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  emptySub: {
    ...typography.description,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  dirWrap: {
    marginTop: spacing.sm,
  },
});
