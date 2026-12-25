import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { HeroScreen, Logo, PrimaryButton } from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import type { UserRole } from '../../shared/types/role';
import { colors, spacing, typography } from '../../theme';
import { RoleCard } from '../components/RoleCard';
import { ParentsIllustration } from '../illustrations/ParentsIllustration';
import { ChildIllustration } from '../illustrations/ChildIllustration';

const CIRCLES = [
  { right: -70, top: -80, size: 230 },
  { right: -20, top: 220, size: 88 },
  { left: 150, top: 56, size: 26 },
];

export function RoleSelectScreen() {
  const { chooseRole } = useRole();
  const [role, setRole] = useState<UserRole | null>(null);
  const [saving, setSaving] = useState(false);

  const handleContinue = async () => {
    if (!role || saving) {
      return;
    }
    setSaving(true);
    try {
      // Saving the role switches to the next screen automatically.
      await chooseRole(role);
    } catch {
      setSaving(false);
      Alert.alert('Something went wrong', 'Please try again.');
    }
  };

  return (
    <HeroScreen
      circles={CIRCLES}
      header={
        <View style={styles.header}>
          <View style={styles.logo}>
            <Logo size={46} />
          </View>
          <Text style={styles.title}>Get started</Text>
          <Text style={styles.subtitle}>
            SensoryGuard protects children from harmful YouTube Shorts.
          </Text>
        </View>
      }
    >
      <Text style={styles.question}>Which one are you?</Text>

      <View style={styles.cards} accessibilityRole="radiogroup">
        <RoleCard
          testID="role-parent"
          label="I'm a parent"
          tone="lavender"
          selected={role === 'parent'}
          onPress={() => setRole('parent')}
          illustration={<ParentsIllustration />}
        />
        <RoleCard
          testID="role-child"
          label="I'm a child"
          tone="orange"
          selected={role === 'child'}
          onPress={() => setRole('child')}
          illustration={<ChildIllustration />}
        />
      </View>

      <View style={styles.spacer} />

      <PrimaryButton
        testID="continue-button"
        title="Continue"
        onPress={handleContinue}
        disabled={!role || saving}
      />
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.title,
    fontSize: 36,
    lineHeight: 44,
    color: colors.textOnPrimary,
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    color: colors.textOnPrimarySoft,
    marginTop: spacing.xs,
    maxWidth: 270,
  },
  question: {
    ...typography.heading,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  cards: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
});
