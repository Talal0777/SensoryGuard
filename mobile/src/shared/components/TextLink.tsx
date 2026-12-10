import React from 'react';
import { Pressable, StyleSheet, Text, type TextStyle } from 'react-native';
import { colors, typography } from '../../theme';

type Props = {
  title: string;
  onPress: () => void;
  style?: TextStyle;
  testID?: string;
  disabled?: boolean;
};

/** Blue text button, e.g. "Forgot password?" or "Sign up". */
export function TextLink({ title, onPress, style, testID, disabled }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      hitSlop={8}
      testID={testID}
    >
      <Text style={[styles.link, disabled && styles.disabled, style]}>
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    ...typography.label,
    fontSize: 15,
    color: colors.primary,
  },
  disabled: {
    opacity: 0.5,
  },
});
