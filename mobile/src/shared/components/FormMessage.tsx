import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';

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
    borderWidth: 1,
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
    borderColor: colors.dangerBorder,
  },
  successBox: {
    backgroundColor: colors.successLight,
    borderColor: colors.successBorder,
  },
  text: {
    ...typography.body,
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
