import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Logo, ScreenContainer } from '../../shared/components';
import { colors, fonts, spacing, typography } from '../../theme';

/** Minimum time the logo stays on screen, in milliseconds. */
export const SPLASH_DURATION_MS = 1500;

/** Logo screen shown while the app loads the saved role and login state. */
export function SplashScreen() {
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
    fontSize: 32,
    lineHeight: 40,
    marginTop: spacing.md,
  },
  tagline: {
    ...typography.body,
    fontFamily: fonts.medium,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
});
