import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

type Tone = 'success' | 'warning' | 'neutral';

const TONES: Record<Tone, { bg: string; border: string; text: string }> = {
  success: {
    bg: colors.successLight,
    border: colors.successBorder,
    text: colors.success,
  },
  warning: {
    bg: colors.warningLight,
    border: colors.warningBorder,
    text: colors.warning,
  },
  neutral: {
    bg: colors.surface,
    border: colors.border,
    text: colors.textSecondary,
  },
};

/** Small rounded label with a coloured dot, e.g. "● Connected". */
export function StatusPill({ label, tone }: { label: string; tone: Tone }) {
  const palette = TONES[tone];
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: palette.text }]} />
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  text: {
    fontSize: 13,
    fontWeight: '600',
  },
});
