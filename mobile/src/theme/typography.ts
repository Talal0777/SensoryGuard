import type { TextStyle } from 'react-native';
import { colors } from './colors';

/**
 * Figtree, bundled in android/app/src/main/assets/fonts. Each weight is its
 * own font family: do not add `fontWeight`, or Android draws a fake bold.
 */
export const fonts = {
  regular: 'Figtree-Regular',
  medium: 'Figtree-Medium',
  semiBold: 'Figtree-SemiBold',
  bold: 'Figtree-Bold',
  extraBold: 'Figtree-ExtraBold',
} as const;

/** Text styles used across the app. Spread these into StyleSheet entries. */
export const typography = {
  /** The one large number on a screen, e.g. today's screen time. */
  display: {
    fontFamily: fonts.extraBold,
    fontSize: 44,
    lineHeight: 54,
    letterSpacing: -1,
    color: colors.textPrimary,
  },
  title: {
    fontFamily: fonts.extraBold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.4,
    color: colors.textPrimary,
  },
  heading: {
    fontFamily: fonts.extraBold,
    fontSize: 20,
    lineHeight: 28,
    color: colors.textPrimary,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    color: colors.textSecondary,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  button: {
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.textOnPrimary,
  },
  caption: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
} satisfies Record<string, TextStyle>;
