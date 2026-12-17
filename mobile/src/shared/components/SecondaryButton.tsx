import React from 'react';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';

type Props = {
  title: string;
  onPress: () => void;
  style?: ViewStyle;
  testID?: string;
  /** "danger" for actions that remove or unlink something. */
  tone?: 'primary' | 'danger';
  disabled?: boolean;
};

/** White outlined button, for less important or destructive actions. */
export function SecondaryButton({
  title,
  onPress,
  style,
  testID,
  tone = 'primary',
  disabled = false,
}: Props) {
  const danger = tone === 'danger';
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        danger && styles.danger,
        pressed && (danger ? styles.dangerPressed : styles.pressed),
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text
        style={[
          styles.label,
          danger && styles.dangerLabel,
          disabled && styles.disabledLabel,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 56,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.primaryLight,
  },
  danger: {
    borderColor: colors.dangerBorder,
  },
  dangerPressed: {
    backgroundColor: colors.dangerLight,
  },
  disabled: {
    borderColor: colors.disabled,
  },
  label: {
    ...typography.button,
    color: colors.primary,
  },
  dangerLabel: {
    color: colors.danger,
  },
  disabledLabel: {
    color: colors.textMuted,
  },
});
