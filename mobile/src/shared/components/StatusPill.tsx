import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing } from '../../theme';

export type StatusTone = 'success' | 'warning' | 'neutral';

const TONES: Record<StatusTone, { bg: string; text: string }> = {
  success: { bg: colors.successLight, text: colors.success },
  warning: { bg: colors.warningLight, text: colors.warning },
  neutral: { bg: colors.primaryLight, text: colors.textSecondary },
};

/** Small rounded label with a coloured dot, e.g. "● Online". */
export function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: StatusTone;
}) {
  const palette = TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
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
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  text: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 18,
  },
});
