import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing, typography } from '../../theme';

type Props = {
  message: string | null;
  tone?: 'error' | 'success';
  testID?: string;
};

/** Box shown above a form for errors from the server or success notes. */
export function FormMessage({ message, tone = 'error', testID }: Props) {
  if (!message) {
    return null;
  }
  const isError = tone === 'error';
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={[styles.box, isError ? styles.errorBox : styles.successBox]}
    >
      <Text
        style={[styles.text, isError ? styles.errorText : styles.successText]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
  },
  successBox: {
    backgroundColor: colors.successLight,
  },
  text: {
    ...typography.body,
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  errorText: {
    color: colors.danger,
  },
  successText: {
    color: colors.success,
  },
});
