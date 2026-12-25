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

/** Light blue button, for less important or destructive actions. */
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
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.primaryBorder,
  },
  danger: {
    backgroundColor: colors.dangerLight,
  },
  dangerPressed: {
    backgroundColor: colors.dangerBorder,
  },
  disabled: {
    backgroundColor: colors.surface,
  },
  label: {
    ...typography.button,
    textAlign: 'center',
    color: colors.primary,
  },
  dangerLabel: {
    color: colors.danger,
  },
  disabledLabel: {
    color: colors.textMuted,
  },
});
