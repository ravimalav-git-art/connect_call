import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

const GALLERY_KEY = 'connectcall_photo_gallery_v1';

export interface GalleryPhoto {
  id: string;
  uri: string;
  fileName: string;
  width?: number;
  height?: number;
  createdAt: number;
  source: 'camera' | 'gallery';
  locationLabel?: string;
  caption?: string;
}

export async function loadGalleryPhotos(): Promise<GalleryPhoto[]> {
  try {
    const raw = await AsyncStorage.getItem(GALLERY_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as GalleryPhoto[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveGalleryPhotos(photos: GalleryPhoto[]): Promise<void> {
  await AsyncStorage.setItem(GALLERY_KEY, JSON.stringify(photos)).catch(() => {});
}

async function ensureCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
  if (granted) {
    return true;
  }
  const status = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
  return status === PermissionsAndroid.RESULTS.GRANTED;
}

export async function capturePhotoWithCamera(locationLabel?: string): Promise<{
  photos: GalleryPhoto[];
  added: GalleryPhoto | null;
}> {
  const allowed = await ensureCameraPermission();
  if (!allowed) {
    throw new Error('Camera permission is required to click a photo.');
  }

  const res = await launchCamera({
    mediaType: 'photo',
    quality: 0.9,
    saveToPhotos: true,
    includeBase64: false,
  });

  if (res.didCancel || !res.assets?.length) {
    const current = await loadGalleryPhotos();
    return { photos: current, added: null };
  }

  if (res.errorCode) {
    throw new Error(res.errorMessage || 'Unable to capture photo.');
  }

  const asset = res.assets[0];
  if (!asset.uri) {
    const current = await loadGalleryPhotos();
    return { photos: current, added: null };
  }

  const item: GalleryPhoto = {
    id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    uri: asset.uri,
    fileName: asset.fileName || `ConnectCall_${Date.now()}.jpg`,
    width: asset.width,
    height: asset.height,
    createdAt: Date.now(),
    source: 'camera',
    locationLabel,
  };

  const prev = await loadGalleryPhotos();
  const next = [item, ...prev];
  await saveGalleryPhotos(next);
  return { photos: next, added: item };
}

export async function pickPhotosFromDevice(locationLabel?: string): Promise<{
  photos: GalleryPhoto[];
  addedCount: number;
}> {
  const res = await launchImageLibrary({
    mediaType: 'photo',
    selectionLimit: 10,
    quality: 0.9,
  });

  if (res.didCancel || !res.assets?.length) {
    const current = await loadGalleryPhotos();
    return { photos: current, addedCount: 0 };
  }

  if (res.errorCode) {
    throw new Error(res.errorMessage || 'Unable to select photos.');
  }

  const prev = await loadGalleryPhotos();
  const existingUris = new Set(prev.map(p => p.uri));
  const additions: GalleryPhoto[] = [];

  res.assets.forEach((asset, idx) => {
    if (!asset.uri || existingUris.has(asset.uri)) {
      return;
    }
    additions.push({
      id: `photo_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      uri: asset.uri,
      fileName: asset.fileName || `Image_${Date.now()}_${idx}.jpg`,
      width: asset.width,
      height: asset.height,
      createdAt: Date.now(),
      source: 'gallery',
      locationLabel,
    });
  });

  const next = [...additions, ...prev];
  await saveGalleryPhotos(next);
  return { photos: next, addedCount: additions.length };
}

export async function deleteGalleryPhoto(id: string): Promise<GalleryPhoto[]> {
  const prev = await loadGalleryPhotos();
  const next = prev.filter(p => p.id !== id);
  await saveGalleryPhotos(next);
  return next;
}

export async function updateGalleryCaption(
  id: string,
  caption: string,
): Promise<GalleryPhoto[]> {
  const prev = await loadGalleryPhotos();
  const next = prev.map(p => (p.id === id ? { ...p, caption: caption.trim() } : p));
  await saveGalleryPhotos(next);
  return next;
}
