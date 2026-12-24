import { Platform } from 'react-native';

export const colors = {
  // Premium Obsidian + Emerald + Cyan glass palette
  background: '#060B10',
  surface: '#0D151D',
  surfaceElevated: '#16222E',
  surfaceCard: '#101B26',
  surfaceGlass: 'rgba(22, 34, 46, 0.72)',
  border: '#1F3040',
  borderBright: 'rgba(0, 208, 156, 0.28)',
  primary: '#00A884',
  primaryDark: '#007E63',
  primaryLight: '#25D366',
  primaryGlow: '#00E5A3',
  primaryMuted: 'rgba(0, 168, 132, 0.16)',
  accentCyan: '#38BDF8',
  accentCyanMuted: 'rgba(56, 189, 248, 0.15)',
  accentAmber: '#FBBF24',
  accentAmberMuted: 'rgba(251, 191, 36, 0.16)',
  accentPurple: '#A78BFA',
  accentPurpleMuted: 'rgba(167, 139, 250, 0.16)',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  danger: '#F43F5E',
  dangerMuted: 'rgba(244, 63, 94, 0.18)',
  warning: '#F59E0B',
  online: '#25D366',
  offline: '#64748B',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(6, 11, 16, 0.88)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 30,
  full: 9999,
} as const;

export const fontFamilies = {
  display: Platform.select({ android: 'sans-serif-medium', ios: 'System', default: 'System' }),
  heading: Platform.select({ android: 'sans-serif-medium', ios: 'System', default: 'System' }),
  body: Platform.select({ android: 'sans-serif', ios: 'System', default: 'System' }),
  light: Platform.select({ android: 'sans-serif-light', ios: 'System', default: 'System' }),
  mono: Platform.select({ android: 'monospace', ios: 'Courier', default: 'monospace' }),
} as const;

export const typography = {
  bigHeading: {
    fontFamily: fontFamilies.display,
    fontSize: 32,
    fontWeight: '800' as const,
    letterSpacing: -0.7,
    lineHeight: 38,
  },
  h1: {
    fontFamily: fontFamilies.display,
    fontSize: 26,
    fontWeight: '700' as const,
    letterSpacing: -0.5,
    lineHeight: 32,
  },
  h2: {
    fontFamily: fontFamilies.heading,
    fontSize: 21,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
    lineHeight: 27,
  },
  h3: {
    fontFamily: fontFamilies.heading,
    fontSize: 17,
    fontWeight: '600' as const,
    letterSpacing: -0.1,
    lineHeight: 23,
  },
  subHeading: {
    fontFamily: fontFamilies.heading,
    fontSize: 14,
    fontWeight: '600' as const,
    letterSpacing: 0.4,
    lineHeight: 20,
  },
  body: {
    fontFamily: fontFamilies.body,
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 22,
  },
  bodyMedium: {
    fontFamily: fontFamilies.heading,
    fontSize: 15,
    fontWeight: '500' as const,
    lineHeight: 21,
  },
  description: {
    fontFamily: fontFamilies.body,
    fontSize: 13.5,
    fontWeight: '400' as const,
    lineHeight: 20,
  },
  caption: {
    fontFamily: fontFamilies.body,
    fontSize: 12.5,
    fontWeight: '400' as const,
    lineHeight: 18,
  },
  small: {
    fontFamily: fontFamilies.heading,
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
    lineHeight: 15,
  },
  monoStat: {
    fontFamily: fontFamilies.mono,
    fontSize: 26,
    fontWeight: '700' as const,
    letterSpacing: -0.5,
  },
};
