import { ENV } from '../config/env';

/**
 * Normalizes a raw phone input into E.164 format (e.g., +919876543210).
 */
export function normalizePhoneNumber(
  raw: string,
  defaultCountryCode = ENV.defaultCountryCode,
): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  const hasPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!digitsOnly) {
    return '';
  }

  if (hasPlus) {
    return `+${digitsOnly}`;
  }

  if (digitsOnly.startsWith('00')) {
    return `+${digitsOnly.slice(2)}`;
  }

  const localDigits = digitsOnly.replace(/^0+/, '');
  const prefix = defaultCountryCode.startsWith('+')
    ? defaultCountryCode
    : `+${defaultCountryCode}`;

  return `${prefix}${localDigits}`;
}

export function isValidE164Phone(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}

export function formatPhoneForDisplay(phone: string): string {
  if (!phone) {
    return '';
  }
  const clean = phone.trim();
  if (clean.length > 10 && clean.startsWith('+')) {
    const ccLen = clean.length - 10;
    return `${clean.slice(0, ccLen)} ${clean.slice(ccLen, ccLen + 5)} ${clean.slice(ccLen + 5)}`;
  }
  return clean;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatLastSeen(epochMs: number): string {
  if (!epochMs) {
    return 'Offline';
  }
  const diffMs = Date.now() - epochMs;
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) {
    return 'Last seen just now';
  }
  if (diffMins < 60) {
    return `Last seen ${diffMins}m ago`;
  }
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    return `Last seen ${diffHours}h ago`;
  }
  const date = new Date(epochMs);
  return `Last seen ${date.toLocaleDateString()}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
