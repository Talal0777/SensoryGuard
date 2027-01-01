import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { IconBadge, PastelCard } from '../../shared/components';
import { formatCountdown } from '../../shared/hooks/useNow';
import { colors, fonts, spacing, typography } from '../../theme';

/** Counts down after too many wrong tries. */
export function WaitCard({ waitMs }: { waitMs: number }) {
  return (
    <PastelCard tone="pink" style={styles.card} testID="wait-card">
      <IconBadge icon="lock" color={colors.danger} size={56} />
      <Text style={styles.title} accessibilityRole="alert">
        Too many wrong tries
      </Text>
      <Text style={styles.text}>Try again in</Text>
      <Text
        style={styles.time}
        maxFontSizeMultiplier={1.4}
        testID="wait-countdown"
      >
        {formatCountdown(waitMs)}
      </Text>
      <Text style={styles.text}>
        The wait gets longer after each set of 5 wrong tries, up to 15 minutes
        at most.
      </Text>
    </PastelCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    marginBottom: spacing.md,
  },
  title: {
    ...typography.heading,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  text: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  time: {
    fontFamily: fonts.extraBold,
    fontSize: 40,
    lineHeight: 50,
    color: colors.danger,
  },
});
