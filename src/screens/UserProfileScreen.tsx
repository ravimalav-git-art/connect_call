import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Edit3,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Share2,
  ShieldCheck,
  Star,
  UserMinus,
  UserPlus,
  Video,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { useCall } from '../context/CallContext';
import {
  EMPTY_CONTACT_DETAILS,
  type ContactExtraDetails,
  getContactDetails,
  saveContactDetails,
} from '../services/contactDetailsService';
import {
  addContactServer,
  fetchCallHistoryServer,
  fetchContactsServer,
  fetchUserProfileServer,
  removeContactServer,
} from '../services/localServerService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { CallHistoryItem, UserProfile } from '../types/models';
import type { RootStackParamList } from '../types/navigation';
import { formatDuration, formatLastSeen, formatPhoneForDisplay } from '../utils/phone';

type Props = NativeStackScreenProps<RootStackParamList, 'UserProfile'>;

export const UserProfileScreen: React.FC<Props> = ({ route, navigation }) => {
  const { uid } = route.params;
  const { profile: currentUser } = useAuth();
  const { startCall } = useCall();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [isContact, setIsContact] = useState(false);
  const [details, setDetails] = useState<ContactExtraDetails>(EMPTY_CONTACT_DETAILS);
  const [peerHistory, setPeerHistory] = useState<CallHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [draft, setDraft] = useState<ContactExtraDetails>(EMPTY_CONTACT_DETAILS);

  const isSelf = currentUser?.uid === uid;

  const openEditor = () => {
    setDraft(details);
    setEditModalOpen(true);
  };

  useEffect(() => {
    if (!editModalOpen) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setEditModalOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [editModalOpen]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchUserProfileServer(uid),
      getContactDetails(uid),
      currentUser ? fetchContactsServer(currentUser.uid).catch(() => []) : Promise.resolve([]),
      currentUser ? fetchCallHistoryServer(currentUser.uid).catch(() => []) : Promise.resolve([]),
    ])
      .then(([fetchedUser, extra, contacts, history]) => {
        if (!active) {
          return;
        }
        setUser(fetchedUser);
        setDetails(extra);
        setDraft(extra);
        setIsContact(contacts.some(c => c.uid === uid));
        setPeerHistory(history.filter(h => h.peerUid === uid).slice(0, 5));
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [uid, currentUser]);

  const handleToggleContact = async () => {
    if (!currentUser || !user) {
      return;
    }
    try {
      if (isContact) {
        await removeContactServer(currentUser.uid, user.uid);
        setIsContact(false);
      } else {
        await addContactServer(currentUser.uid, user.uid);
        setIsContact(true);
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update contact.');
    }
  };

  const handleToggleFavorite = async () => {
    const updated = await saveContactDetails(uid, { isFavorite: !details.isFavorite });
    setDetails(updated);
  };

  const handleSaveDetails = async () => {
    const updated = await saveContactDetails(uid, draft);
    setDetails(updated);
    setEditModalOpen(false);
  };

  const handleShareContact = async () => {
    if (!user) {
      return;
    }
    const lines = [
      `Name: ${user.displayName}`,
      `Phone: ${formatPhoneForDisplay(user.phoneNumber)}`,
      details.company ? `Company: ${details.company}` : '',
      details.jobTitle ? `Role: ${details.jobTitle}` : '',
      details.email ? `Email: ${details.email}` : '',
    ].filter(Boolean);
    await Share.share({ message: lines.join('\n') }).catch(() => {});
  };

  if (loading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.primaryGlow} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.loadingWrap}>
        <Text style={styles.notFoundText}>Contact details unavailable.</Text>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backFallback}>
          <Text style={styles.backFallbackText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <ArrowLeft size={21} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {isSelf ? 'My Profile' : 'Contact Details'}
          </Text>
          <View style={styles.headerRight}>
            {!isSelf && (
              <TouchableOpacity onPress={handleToggleFavorite} style={styles.backBtn}>
                <Star
                  size={18}
                  color={details.isFavorite ? colors.accentAmber : colors.textSecondary}
                  fill={details.isFavorite ? colors.accentAmber : 'none'}
                />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() =>
                isSelf
                  ? navigation.navigate('ProfileSetup', {
                      phoneNumber: user.phoneNumber,
                      isEditing: true,
                    })
                  : openEditor()
              }
              style={styles.backBtn}>
              <Edit3 size={18} color={colors.primaryGlow} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Executive Hero Card */}
        <View style={styles.heroCard}>
          <Avatar
            name={user.displayName}
            photoURL={user.photoURL}
            size={104}
            isOnline={user.isOnline}
            showStatusDot
          />
          <Text style={styles.name}>{user.displayName}</Text>
          {(details.jobTitle || details.company) && (
            <Text style={styles.roleText}>
              {[details.jobTitle, details.company].filter(Boolean).join(' • ')}
            </Text>
          )}
          <Text style={styles.phone}>{formatPhoneForDisplay(user.phoneNumber)}</Text>
          <View style={[styles.statusPill, user.isOnline && styles.statusPillOnline]}>
            <Text style={[styles.status, user.isOnline && styles.statusOnline]}>
              {user.isOnline ? 'Online Now' : formatLastSeen(user.lastSeen)}
            </Text>
          </View>
        </View>

        {!isSelf && (
          <View style={styles.callActions}>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('Chat', {
                  peer: {
                    uid: user.uid,
                    displayName: user.displayName,
                    phoneNumber: user.phoneNumber,
                    photoURL: user.photoURL,
                    isOnline: user.isOnline,
                    lastSeen: user.lastSeen,
                  },
                })
              }
              style={styles.actionCard}>
              <MessageSquare size={20} color={colors.accentCyan} />
              <Text style={styles.actionText}>Chat</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() =>
                startCall({
                  calleeUid: user.uid,
                  peerName: user.displayName,
                  peerPhone: user.phoneNumber,
                  peerPhotoURL: user.photoURL,
                  callType: 'audio',
                })
              }
              style={styles.actionCard}>
              <Phone size={20} color={colors.primaryGlow} />
              <Text style={styles.actionText}>Audio</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() =>
                startCall({
                  calleeUid: user.uid,
                  peerName: user.displayName,
                  peerPhone: user.phoneNumber,
                  peerPhotoURL: user.photoURL,
                  callType: 'video',
                })
              }
              style={styles.actionCard}>
              <Video size={20} color={colors.primaryLight} />
              <Text style={styles.actionText}>Video</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleShareContact} style={styles.actionCard}>
              <Share2 size={20} color={colors.accentAmber} />
              <Text style={styles.actionText}>Share</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Professional Contact Details Card */}
        <View style={styles.infoCard}>
          <View style={styles.cardTopRow}>
            <Text style={styles.sectionLabel}>Professional & Personal Info</Text>
            <TouchableOpacity onPress={openEditor} hitSlop={12}>
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.detailRow}>
            <Phone size={16} color={colors.primaryGlow} />
            <View style={styles.detailMeta}>
              <Text style={styles.detailKey}>Mobile Number</Text>
              <Text style={styles.detailVal} selectable>
                {formatPhoneForDisplay(user.phoneNumber)}
              </Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Building2 size={16} color={colors.accentCyan} />
            <View style={styles.detailMeta}>
              <Text style={styles.detailKey}>Company / Organization</Text>
              <Text style={styles.detailVal}>{details.company || 'Tap Edit to add'}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Briefcase size={16} color={colors.accentPurple} />
            <View style={styles.detailMeta}>
              <Text style={styles.detailKey}>Designation / Role</Text>
              <Text style={styles.detailVal}>{details.jobTitle || 'Tap Edit to add'}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Mail size={16} color={colors.accentAmber} />
            <View style={styles.detailMeta}>
              <Text style={styles.detailKey}>Email Address</Text>
              <Text style={styles.detailVal} selectable>
                {details.email || 'Tap Edit to add'}
              </Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <MapPin size={16} color={colors.primaryLight} />
            <View style={styles.detailMeta}>
              <Text style={styles.detailKey}>Location</Text>
              <Text style={styles.detailVal}>{details.location || 'Tap Edit to add'}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Calendar size={16} color={colors.accentCyan} />
            <View style={styles.detailMeta}>
              <Text style={styles.detailKey}>Birthday</Text>
              <Text style={styles.detailVal}>{details.birthday || 'Not set'}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <FileText size={16} color={colors.textSecondary} />
            <View style={styles.detailMeta}>
              <Text style={styles.detailKey}>About & Notes</Text>
              <Text style={styles.detailVal}>
                {details.notes || user.about || 'Available on NEXORA'}
              </Text>
            </View>
          </View>

          {!isSelf && (
            <TouchableOpacity
              onPress={handleToggleContact}
              style={[styles.contactToggleBtn, isContact && styles.removeBtn]}>
              {isContact ? (
                <UserMinus size={18} color={colors.danger} />
              ) : (
                <UserPlus size={18} color={colors.white} />
              )}
              <Text style={[styles.contactToggleText, isContact && { color: colors.danger }]}>
                {isContact ? 'Remove from Contacts' : 'Save to Contacts'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Call History with this Contact */}
        {!isSelf && peerHistory.length > 0 && (
          <View style={styles.infoCard}>
            <Text style={styles.sectionLabel}>Recent Interactions</Text>
            {peerHistory.map(h => (
              <View key={h.callId} style={styles.histRow}>
                <Text style={styles.histType}>
                  {h.direction === 'outgoing' ? '↗ Outgoing' : '↙ Incoming'} {h.type.toUpperCase()}
                </Text>
                <Text style={styles.histRight}>
                  {h.durationSeconds > 0 ? formatDuration(h.durationSeconds) : h.status} •{' '}
                  {new Date(h.startedAt).toLocaleDateString()}
                </Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.encryptionNote}>
          <ShieldCheck size={16} color={colors.primaryGlow} />
          <Text style={styles.encryptionText}>
            NEXORA ID: {user.uid.slice(0, 14)}... • WebRTC Media Encrypted
          </Text>
        </View>
      </ScrollView>

      {/* Edit Contact Details Modal */}
      {editModalOpen && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {isSelf ? 'Edit My Info' : 'Edit Contact Details'}
            </Text>
            <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLbl}>Company</Text>
              <TextInput
                value={draft.company}
                onChangeText={val => setDraft(p => ({ ...p, company: val }))}
                placeholder="Company name"
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
              <Text style={styles.fieldLbl}>Role / Title</Text>
              <TextInput
                value={draft.jobTitle}
                onChangeText={val => setDraft(p => ({ ...p, jobTitle: val }))}
                placeholder="Product Manager, Developer..."
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
              <Text style={styles.fieldLbl}>Email</Text>
              <TextInput
                value={draft.email}
                onChangeText={val => setDraft(p => ({ ...p, email: val }))}
                placeholder="email@example.com"
                placeholderTextColor={colors.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.modalInput}
              />
              <Text style={styles.fieldLbl}>Location</Text>
              <TextInput
                value={draft.location}
                onChangeText={val => setDraft(p => ({ ...p, location: val }))}
                placeholder="City, Country"
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
              <Text style={styles.fieldLbl}>Birthday</Text>
              <TextInput
                value={draft.birthday}
                onChangeText={val => setDraft(p => ({ ...p, birthday: val }))}
                placeholder="DD MMM YYYY"
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
              <Text style={styles.fieldLbl}>Notes</Text>
              <TextInput
                value={draft.notes}
                onChangeText={val => setDraft(p => ({ ...p, notes: val }))}
                placeholder="Important notes..."
                placeholderTextColor={colors.textMuted}
                multiline
                style={[styles.modalInput, styles.modalNotes]}
              />
            </ScrollView>
            <View style={styles.modalBtns}>
              <TouchableOpacity
                onPress={() => setEditModalOpen(false)}
                style={styles.modalCancelBtn}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveDetails} style={styles.modalSaveBtn}>
                <Text style={styles.modalSaveText}>Save Details</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  page: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  loadingWrap: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  backFallback: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  backFallbackText: {
    color: colors.white,
    fontWeight: '700',
  },
  headerRow: {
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
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  heroCard: {
    margin: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderBright,
    alignItems: 'center',
  },
  name: {
    ...typography.h1,
    color: colors.textPrimary,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  roleText: {
    ...typography.description,
    color: colors.accentCyan,
    marginTop: 2,
    textAlign: 'center',
  },
  phone: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: 4,
  },
  statusPill: {
    marginTop: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
  },
  statusPillOnline: {
    backgroundColor: colors.primaryMuted,
  },
  status: {
    ...typography.small,
    color: colors.textMuted,
  },
  statusOnline: {
    color: colors.primaryGlow,
  },
  callActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  actionCard: {
    flex: 1,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionText: {
    ...typography.small,
    color: colors.textPrimary,
  },
  infoCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionLabel: {
    ...typography.subHeading,
    color: colors.primaryGlow,
    textTransform: 'uppercase',
  },
  editLink: {
    ...typography.subHeading,
    color: colors.accentCyan,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailMeta: {
    flex: 1,
  },
  detailKey: {
    ...typography.small,
    color: colors.textMuted,
  },
  detailVal: {
    ...typography.body,
    color: colors.textPrimary,
    marginTop: 2,
  },
  contactToggleBtn: {
    marginTop: spacing.lg,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  removeBtn: {
    backgroundColor: colors.dangerMuted,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
  },
  contactToggleText: {
    ...typography.bodyMedium,
    color: colors.white,
    fontWeight: '700',
  },
  histRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  histType: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  histRight: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  encryptionNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
  },
  encryptionText: {
    ...typography.caption,
    color: colors.textPrimary,
    flex: 1,
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing.xl,
    maxHeight: '85%',
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  modalScroll: {
    maxHeight: 400,
  },
  fieldLbl: {
    ...typography.small,
    color: colors.textSecondary,
    marginBottom: 4,
    marginTop: spacing.sm,
  },
  modalInput: {
    height: 44,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
  },
  modalNotes: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  modalBtns: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  modalCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    ...typography.bodyMedium,
    color: colors.textSecondary,
  },
  modalSaveBtn: {
    flex: 1,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveText: {
    ...typography.bodyMedium,
    color: colors.white,
    fontWeight: '700',
  },
});
