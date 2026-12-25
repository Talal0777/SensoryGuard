/**
 * App colour palette: white pages, navy blue headers and buttons, and soft
 * pastel cards. Use these names in components instead of raw hex values.
 */
export const colors = {
  // Brand
  primary: '#243F9C',
  primaryPressed: '#1B3180',
  primaryLight: '#EDF0FB',
  primaryBorder: '#C6D0FA',
  /** Pink circles and progress bars on navy. Too light for text. */
  accent: '#F59CA9',

  // Surfaces
  background: '#FFFFFF',
  surface: '#F7F8FD',
  peach: '#FFEDE4',
  peachLight: '#FFF4EE',
  peachDark: '#F8DDD0',
  border: '#E8EAF2',
  inputBorder: '#CBD1E4',

  // Text
  textPrimary: '#141B34',
  textSecondary: '#565F7A',
  textMuted: '#6B7490',
  textOnPrimary: '#FFFFFF',
  /** Softer text on navy headers. */
  textOnPrimarySoft: '#E3E8FB',

  // States
  disabled: '#C3C9DC',
  danger: '#B4304F',
  dangerLight: '#FFF0F1',
  dangerBorder: '#FBCBD1',
  success: '#0F6139',
  successLight: '#DDF7E6',
  successBorder: '#BDEBCF',
  warning: '#8F4A00',
  warningLight: '#FFEBCF',
  warningBorder: '#FFD7A6',
  online: '#23A566',

  // Fixed
  white: '#FFFFFF',
  shadow: '#1C285C',
  backdrop: 'rgba(15, 22, 56, 0.5)',
} as const;

export type ColorName = keyof typeof colors;

/** Soft two-colour gradients for cards, with a readable colour for icons. */
export const pastels = {
  pink: { from: '#FFE3E3', to: '#FBCBD1', ink: colors.danger },
  orange: { from: '#FFEBCF', to: '#FFD7A6', ink: colors.warning },
  lavender: { from: '#E2E7FF', to: '#C6D0FA', ink: colors.primary },
  green: { from: '#DDF7E6', to: '#BDEBCF', ink: colors.success },
} as const;

export type PastelName = keyof typeof pastels;
