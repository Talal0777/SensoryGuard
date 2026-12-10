import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, ScreenContainer } from '../../shared/components';
import { saveRole } from '../../shared/storage/roleStorage';
import type { UserRole } from '../../shared/types/role';
import type { RootScreenProps } from '../../navigation/types';
import { spacing, typography } from '../../theme';
import { RoleCard } from '../components/RoleCard';
import { ParentsIllustration } from '../illustrations/ParentsIllustration';
import { ChildIllustration } from '../illustrations/ChildIllustration';

export function RoleSelectScreen({
  navigation,
}: RootScreenProps<'RoleSelect'>) {
  const [role, setRole] = useState<UserRole | null>(null);
  const [saving, setSaving] = useState(false);

  const handleContinue = async () => {
    if (!role || saving) {
      return;
    }
    setSaving(true);
    try {
      await saveRole(role);
      navigation.replace(role === 'parent' ? 'ParentHome' : 'ChildHome');
    } catch {
      setSaving(false);
      Alert.alert('Something went wrong', 'Please try again.');
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={styles.title}>Get started</Text>
        <Text style={styles.subtitle}>
          SensoryGuard protects children from harmful YouTube Shorts.
        </Text>
      </View>

      <Text style={styles.question}>Which one are you?</Text>

      <View style={styles.cards} accessibilityRole="radiogroup">
        <RoleCard
          testID="role-parent"
          label="I'm a parent"
          selected={role === 'parent'}
          onPress={() => setRole('parent')}
          illustration={<ParentsIllustration />}
        />
        <View style={styles.cardGap} />
        <RoleCard
          testID="role-child"
          label="I'm a child"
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
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.xl,
  },
  title: {
    ...typography.title,
  },
  subtitle: {
    ...typography.body,
    marginTop: spacing.sm,
  },
  question: {
    ...typography.heading,
    textAlign: 'center',
    marginTop: spacing.xxl,
  },
  cards: {
    flexDirection: 'row',
    marginTop: spacing.lg,
  },
  cardGap: {
    width: spacing.md,
  },
  spacer: {
    flex: 1,
  },
});
