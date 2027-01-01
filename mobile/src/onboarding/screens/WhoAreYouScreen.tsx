import React, { useCallback, useState } from 'react';
import { Alert, BackHandler, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { TitleScreen } from '../../childMode/components/TitleScreen';
import type { RootScreenProps } from '../../navigation/types';
import { PrimaryButton } from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import type { UserRole } from '../../shared/types/role';
import { spacing, typography } from '../../theme';
import { RoleCard } from '../components/RoleCard';
import { ChildIllustration } from '../illustrations/ChildIllustration';
import { ParentsIllustration } from '../illustrations/ParentsIllustration';

/** For two phones: whose phone is this one? */
export function WhoAreYouScreen({ navigation }: RootScreenProps<'WhoAreYou'>) {
  const { chooseRole } = useRole();
  const [role, setRole] = useState<UserRole | null>(null);
  const [saving, setSaving] = useState(false);

  // After "I'm not a parent" this is the first screen, with nothing under it.
  const goBack = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.replace('RoleSelect');
    }
    return true;
  }, [navigation]);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        goBack,
      );
      return () => subscription.remove();
    }, [goBack]),
  );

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
    <TitleScreen
      testID="who-are-you"
      title="Supervise other devices"
      subtitle="Set this up on both phones: yours and your child's."
      onBack={goBack}
    >
      <Text style={styles.question}>Which one are you?</Text>
      <View style={styles.cards} accessibilityRole="radiogroup">
        <RoleCard
          testID="role-parent"
          label="I'm a parent"
          text="This is my phone"
          tone="lavender"
          selected={role === 'parent'}
          onPress={() => setRole('parent')}
          illustration={<ParentsIllustration />}
        />
        <RoleCard
          testID="role-child"
          label="I'm a child"
          text="This is my phone"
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
    </TitleScreen>
  );
}

const styles = StyleSheet.create({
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
