import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import type { RootScreenProps } from '../../navigation/types';
import { HeroScreen, Logo, PrimaryButton } from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import { colors, spacing, typography } from '../../theme';
import { RoleCard } from '../components/RoleCard';
import { ChildModeIllustration } from '../illustrations/ChildModeIllustration';
import { PhonesIllustration } from '../illustrations/PhonesIllustration';

const CIRCLES = [
  { right: -70, top: -80, size: 230 },
  { right: -20, top: 220, size: 88 },
  { left: 150, top: 56, size: 26 },
];

type Use = 'child-mode' | 'supervise';

/** The first page: one phone that is shared, or two phones that are linked. */
export function RoleSelectScreen({
  navigation,
}: RootScreenProps<'RoleSelect'>) {
  const { chooseRole } = useRole();
  const [use, setUse] = useState<Use | null>(null);
  const [saving, setSaving] = useState(false);

  const handleContinue = async () => {
    if (!use || saving) {
      return;
    }
    if (use === 'supervise') {
      navigation.navigate('WhoAreYou');
      return;
    }
    setSaving(true);
    try {
      // Only a parent starts Child mode, after logging in. Saving the role
      // switches to the next screen automatically.
      await chooseRole('parent', { childMode: true });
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
      <Text style={styles.question}>How will you use this phone?</Text>

      <View style={styles.cards} accessibilityRole="radiogroup">
        <RoleCard
          testID="use-child-mode"
          label="Child mode"
          text="Give this phone to your child"
          tone="orange"
          selected={use === 'child-mode'}
          onPress={() => setUse('child-mode')}
          illustration={<ChildModeIllustration />}
        />
        <RoleCard
          testID="use-supervise"
          label="Supervise other devices"
          text="Link your phone with your child's phone"
          tone="lavender"
          selected={use === 'supervise'}
          onPress={() => setUse('supervise')}
          illustration={<PhonesIllustration />}
        />
      </View>

      <View style={styles.spacer} />

      <PrimaryButton
        testID="continue-button"
        title="Continue"
        onPress={handleContinue}
        disabled={!use || saving}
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
