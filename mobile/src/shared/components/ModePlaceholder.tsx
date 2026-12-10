import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';
import { Logo } from './Logo';
import { ScreenContainer } from './ScreenContainer';
import { SecondaryButton } from './SecondaryButton';

type Props = {
  title: string;
  description: string;
  nextSteps: string[];
  /** Shown only in development builds, to go back to role selection. */
  onResetRole?: () => void;
};

/** Temporary home screen until the real parent and child features are built. */
export function ModePlaceholder({
  title,
  description,
  nextSteps,
  onResetRole,
}: Props) {
  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Logo size={56} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Coming next</Text>
        {nextSteps.map(step => (
          <Text key={step} style={styles.step}>
            {'•'} {step}
          </Text>
        ))}
      </View>

      <View style={styles.spacer} />

      {__DEV__ && onResetRole ? (
        <SecondaryButton
          testID="reset-role-button"
          title="Change role (dev only)"
          onPress={onResetRole}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.xl,
  },
  title: {
    ...typography.title,
    marginTop: spacing.md,
  },
  description: {
    ...typography.body,
    marginTop: spacing.sm,
  },
  card: {
    marginTop: spacing.xl,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  cardTitle: {
    ...typography.label,
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  step: {
    ...typography.body,
    marginTop: spacing.xs,
  },
  spacer: {
    flex: 1,
  },
});
