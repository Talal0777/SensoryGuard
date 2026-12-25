import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '../../theme';
import { FocusStatusBar } from './FocusStatusBar';

type Props = {
  children: React.ReactNode;
  /** Adds the standard side and vertical padding. Defaults to true. */
  padded?: boolean;
  style?: ViewStyle;
};

/** White, safe-area-aware wrapper for screens without a coloured header. */
export function ScreenContainer({ children, padded = true, style }: Props) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <FocusStatusBar />
      <View style={[styles.content, padded && styles.padded, style]}>
        {children}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.md,
  },
});
