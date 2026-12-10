/**
 * App colour palette: white surfaces with blue actions.
 * Use these names in components instead of raw hex values.
 */
export const colors = {
  // Brand
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  primaryLight: '#EFF6FF',
  primaryBorder: '#BFDBFE',

  // Surfaces
  background: '#FFFFFF',
  surface: '#F8FAFC',
  border: '#E2E8F0',

  // Text
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  textOnPrimary: '#FFFFFF',

  // States
  disabled: '#CBD5E1',
  danger: '#DC2626',
  dangerLight: '#FEF2F2',
  dangerBorder: '#FECACA',
  success: '#16A34A',
  successLight: '#F0FDF4',
  successBorder: '#BBF7D0',
  warning: '#D97706',
  warningLight: '#FFFBEB',
  warningBorder: '#FDE68A',

  // Fixed
  white: '#FFFFFF',
  shadow: '#0F172A',
} as const;

export type ColorName = keyof typeof colors;
