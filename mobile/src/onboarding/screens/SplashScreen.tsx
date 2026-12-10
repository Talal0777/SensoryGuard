import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Logo, ScreenContainer } from '../../shared/components';
import { getSavedRole } from '../../shared/storage/roleStorage';
import type { UserRole } from '../../shared/types/role';
import type {
  RootScreenProps,
  RootStackParamList,
} from '../../navigation/types';
import { colors, spacing, typography } from '../../theme';

/** How long the logo stays on screen, in milliseconds. */
export const SPLASH_DURATION_MS = 1500;

const HOME_FOR_ROLE: Record<UserRole, keyof RootStackParamList> = {
  parent: 'ParentHome',
  child: 'ChildHome',
};

export function SplashScreen({ navigation }: RootScreenProps<'Splash'>) {
  useEffect(() => {
    let cancelled = false;

    const wait = new Promise<void>(resolve =>
      setTimeout(resolve, SPLASH_DURATION_MS),
    );
    const loadRole = getSavedRole().catch(() => null);

    Promise.all([loadRole, wait]).then(([role]) => {
      if (cancelled) {
        return;
      }
      const next = role ? HOME_FOR_ROLE[role] : 'RoleSelect';
      navigation.replace(next);
    });

    return () => {
      cancelled = true;
    };
  }, [navigation]);

  return (
    <ScreenContainer>
      <View style={styles.center} testID="splash-screen">
        <Logo size={112} />
        <Text style={styles.name}>SensoryGuard</Text>
        <Text style={styles.tagline}>Safer Shorts for kids</Text>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    ...typography.title,
    marginTop: spacing.lg,
  },
  tagline: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
});
