/**
 * Токены дизайна — источник истины из design.md (раздел 2).
 * Компоненты не используют «магические» значения.
 */

export const colors = {
  bg: '#F5F6FA',
  surface: '#FFFFFF',
  surface2: '#EEF1F6',
  border: '#DDE1E8',
  borderStrong: '#C3C9D4',
  text: '#1A1D26',
  textSecondary: '#5B6270',
  textMuted: '#8A91A0',
  primary: '#3B5BDB',
  primaryHover: '#364FC7',
  primaryPressed: '#2B44A8',
  primarySoft: '#E7ECFF',
  onPrimary: '#FFFFFF',
  success: '#2F9E44',
  successSoft: '#D3F9D8',
  warning: '#E8590C',
  warningSoft: '#FFF4E6',
  error: '#E03131',
  errorSoft: '#FFE3E3',
  diffAddedBg: '#D3F9D8',
  diffAddedText: '#2B8A3E',
  diffRemovedBg: '#FFE3E3',
  diffRemovedText: '#C92A2A',
  offline: '#6B7280',
  focus: '#748FFC',
} as const;

export const darkColors = {
  bg: '#12141A',
  surface: '#1B1E26',
  surface2: '#242835',
  border: '#333846',
  borderStrong: '#454D5F',
  text: '#ECEEF2',
  textSecondary: '#A3A9B7',
  textMuted: '#7C8394',
  primary: '#748FFC',
  primaryHover: '#8AA2FF',
  primaryPressed: '#5F7BF0',
  primarySoft: '#26305A',
  onPrimary: '#12141A',
  success: '#63E6BE',
  successSoft: '#1F3B2A',
  warning: '#FFC078',
  warningSoft: '#3B2E1A',
  error: '#FF8787',
  errorSoft: '#472126',
  diffAddedBg: '#1F3B2A',
  diffAddedText: '#69DB7C',
  diffRemovedBg: '#472126',
  diffRemovedText: '#FF8787',
  offline: '#868E96',
  focus: '#748FFC',
} as const;

export type ThemeColors = typeof colors;

export const typography = {
  display: { size: 24, height: 32, weight: 700 },
  h1: { size: 20, height: 28, weight: 650 },
  h2: { size: 16, height: 24, weight: 600 },
  body: { size: 15, height: 24, weight: 400 },
  bodyStrong: { size: 15, height: 24, weight: 600 },
  small: { size: 13, height: 20, weight: 400 },
  caption: { size: 12, height: 16, weight: 500 },
} as const;

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

export const shadows = {
  sm: '0 1px 2px rgba(16, 24, 40, 0.06)',
  md: '0 4px 12px rgba(16, 24, 40, 0.10)',
  lg: '0 12px 32px rgba(16, 24, 40, 0.16)',
} as const;

export const motion = {
  fast: '150ms ease-out',
  normal: '200ms ease-out',
  slow: '300ms ease-out',
} as const;

export const breakpoints = {
  desktopWide: 1200,
  desktop: 900,
  tablet: 600,
} as const;

/** Тема для тёмного режима (опционально, по дизайну). */
export function getTheme(dark: boolean): ThemeColors {
  return (dark ? darkColors : colors) as ThemeColors;
}