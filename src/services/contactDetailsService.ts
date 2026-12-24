import AsyncStorage from '@react-native-async-storage/async-storage';

const CONTACT_META_KEY = 'connectcall_contact_meta_v1';

export interface ContactExtraDetails {
  email: string;
  company: string;
  jobTitle: string;
  location: string;
  birthday: string;
  notes: string;
  isFavorite: boolean;
}

export const EMPTY_CONTACT_DETAILS: ContactExtraDetails = {
  email: '',
  company: '',
  jobTitle: '',
  location: '',
  birthday: '',
  notes: '',
  isFavorite: false,
};

export async function loadAllContactDetails(): Promise<Record<string, ContactExtraDetails>> {
  try {
    const raw = await AsyncStorage.getItem(CONTACT_META_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ContactExtraDetails>) : {};
  } catch {
    return {};
  }
}

export async function getContactDetails(uid: string): Promise<ContactExtraDetails> {
  const all = await loadAllContactDetails();
  return { ...EMPTY_CONTACT_DETAILS, ...(all[uid] || {}) };
}

export async function saveContactDetails(
  uid: string,
  partial: Partial<ContactExtraDetails>,
): Promise<ContactExtraDetails> {
  const all = await loadAllContactDetails();
  const next: ContactExtraDetails = {
    ...EMPTY_CONTACT_DETAILS,
    ...(all[uid] || {}),
    ...partial,
  };
  all[uid] = next;
  await AsyncStorage.setItem(CONTACT_META_KEY, JSON.stringify(all)).catch(() => {});
  return next;
}
