import type { TextStyle } from 'react-native';
import { colors } from './colors';

/** Text styles used across the app. Spread these into StyleSheet entries. */
export const typography = {
  title: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  heading: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
    color: colors.textSecondary,
  },
  label: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  button: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    color: colors.textOnPrimary,
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    color: colors.textMuted,
  },
} satisfies Record<string, TextStyle>;
