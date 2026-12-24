import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ArrowLeft,
  Camera,
  ImagePlus,
  Images,
  MapPin,
  Share2,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  type GalleryPhoto,
  capturePhotoWithCamera,
  deleteGalleryPhoto,
  loadGalleryPhotos,
  pickPhotosFromDevice,
  updateGalleryCaption,
} from '../services/galleryService';
import { loadSavedCity } from '../services/weatherService';
import { colors, radius, spacing, typography } from '../theme/theme';
import type { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'PhotoGallery'>;

const SCREEN_WIDTH = Dimensions.get('window').width;
const TILE_SIZE = Math.floor((SCREEN_WIDTH - spacing.lg * 2 - spacing.sm * 2) / 3);

export const PhotoGalleryScreen: React.FC<Props> = ({ navigation }) => {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [selected, setSelected] = useState<GalleryPhoto | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [locationLabel, setLocationLabel] = useState<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    const [list, city] = await Promise.all([loadGalleryPhotos(), loadSavedCity()]);
    setPhotos(list);
    if (city?.name) {
      setLocationLabel(city.admin1 ? `${city.name}, ${city.admin1}` : city.name);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleTakePhoto = async () => {
    try {
      const res = await capturePhotoWithCamera(locationLabel);
      setPhotos(res.photos);
      if (res.added) {
        setSelected(res.added);
        setCaptionDraft(res.added.caption || '');
      }
    } catch (err) {
      Alert.alert(
        'Camera Error',
        err instanceof Error ? err.message : 'Unable to click photo.',
      );
    }
  };

  const handleImportPhotos = async () => {
    try {
      const res = await pickPhotosFromDevice(locationLabel);
      setPhotos(res.photos);
    } catch (err) {
      Alert.alert(
        'Gallery Error',
        err instanceof Error ? err.message : 'Unable to open device gallery.',
      );
    }
  };

  const handleSaveCaption = async () => {
    if (!selected) {
      return;
    }
    const next = await updateGalleryCaption(selected.id, captionDraft);
    setPhotos(next);
    const updated = next.find(p => p.id === selected.id) || null;
    setSelected(updated);
    Alert.alert('Saved', 'Photo note updated.');
  };

  const handleDelete = (item: GalleryPhoto) => {
    Alert.alert('Delete Photo', 'Remove this photo from ConnectCall gallery?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const next = await deleteGalleryPhoto(item.id);
          setPhotos(next);
          if (selected?.id === item.id) {
            setSelected(null);
          }
        },
      },
    ]);
  };

  const handleShare = async (item: GalleryPhoto) => {
    await Share.share({
      message: item.caption || item.fileName,
      url: item.uri,
    }).catch(() => {});
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerMeta}>
          <Text style={styles.title}>Photo Gallery</Text>
          <Text style={styles.subtitle}>
            {photos.length} {photos.length === 1 ? 'photo' : 'photos'} captured & saved
          </Text>
        </View>
        <TouchableOpacity onPress={handleTakePhoto} style={styles.camQuickBtn}>
          <Camera size={18} color={colors.white} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={photos}
        keyExtractor={item => item.id}
        numColumns={3}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.actionRow}>
            <TouchableOpacity
              onPress={handleTakePhoto}
              activeOpacity={0.85}
              style={[styles.actionCard, styles.cameraCard]}>
              <View style={styles.actionIconCam}>
                <Camera size={22} color={colors.primaryGlow} />
              </View>
              <Text style={styles.actionTitle}>Click Photo</Text>
              <Text style={styles.actionDesc}>Opens camera & saves here</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleImportPhotos}
              activeOpacity={0.85}
              style={[styles.actionCard, styles.libraryCard]}>
              <View style={styles.actionIconLib}>
                <ImagePlus size={22} color={colors.accentCyan} />
              </View>
              <Text style={styles.actionTitle}>Phone Gallery</Text>
              <Text style={styles.actionDesc}>Add photos from device</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => {
              setSelected(item);
              setCaptionDraft(item.caption || '');
            }}
            activeOpacity={0.85}
            style={styles.tileWrap}>
            <Image source={{ uri: item.uri }} style={styles.tileImg} resizeMode="cover" />
            <View style={styles.tileBadge}>
              <Camera size={10} color={colors.white} />
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Images size={44} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Photos in Gallery Yet</Text>
            <Text style={styles.emptySub}>
              Upar "Click Photo" dabakar koi bhi photo khichein — woh seedha aapki is gallery mein aur phone gallery mein dikhegi.
            </Text>
          </View>
        }
      />

      {/* Fullscreen Viewer Modal */}
      <Modal
        visible={Boolean(selected)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}>
        {selected && (
          <View style={styles.modalBackdrop}>
            <View style={styles.modalTopBar}>
              <TouchableOpacity
                onPress={() => setSelected(null)}
                style={styles.modalIconBtn}>
                <X size={20} color={colors.textPrimary} />
              </TouchableOpacity>
              <View style={styles.modalActions}>
                <TouchableOpacity
                  onPress={() => handleShare(selected)}
                  style={styles.modalIconBtn}>
                  <Share2 size={18} color={colors.accentCyan} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleDelete(selected)}
                  style={styles.modalIconBtn}>
                  <Trash2 size={18} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.previewWrap}>
              <Image
                source={{ uri: selected.uri }}
                style={styles.fullImage}
                resizeMode="contain"
              />
            </View>

            <View style={styles.metaCard}>
              <View style={styles.metaLine}>
                <Text style={styles.metaTime}>
                  {new Date(selected.createdAt).toLocaleString()}
                </Text>
                {selected.locationLabel && (
                  <View style={styles.locTag}>
                    <MapPin size={12} color={colors.primaryGlow} />
                    <Text style={styles.locTagText}>{selected.locationLabel}</Text>
                  </View>
                )}
              </View>
              <View style={styles.captionRow}>
                <TextInput
                  value={captionDraft}
                  onChangeText={setCaptionDraft}
                  placeholder="Add a caption or note..."
                  placeholderTextColor={colors.textMuted}
                  style={styles.captionInput}
                />
                <TouchableOpacity onPress={handleSaveCaption} style={styles.saveCapBtn}>
                  <Text style={styles.saveCapText}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flex: 1,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  camQuickBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  actionCard: {
    flex: 1,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.md,
    borderWidth: 1,
  },
  cameraCard: {
    borderColor: colors.borderBright,
  },
  libraryCard: {
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  actionIconCam: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  actionIconLib: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.accentCyanMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  actionTitle: {
    ...typography.subHeading,
    color: colors.textPrimary,
  },
  actionDesc: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: 2,
  },
  gridRow: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  tileWrap: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tileImg: {
    width: '100%',
    height: '100%',
  },
  tileBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(6, 11, 16, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.md,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  emptySub: {
    ...typography.description,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 11, 16, 0.96)',
    justifyContent: 'space-between',
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  modalTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modalIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.md,
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  metaCard: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  metaLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaTime: {
    ...typography.small,
    color: colors.textSecondary,
  },
  locTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  locTagText: {
    ...typography.small,
    color: colors.primaryGlow,
  },
  captionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  captionInput: {
    flex: 1,
    height: 40,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: 13,
  },
  saveCapBtn: {
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCapText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
});
