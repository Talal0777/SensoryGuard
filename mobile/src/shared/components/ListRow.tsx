import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme';
import { Icon, type IconName } from './Icon';
import { IconBadge } from './IconBadge';

type Props = {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress: () => void;
  /** "danger" for rows that remove or unlink something. */
  tone?: 'primary' | 'danger';
  /** Arrow on the right, for rows that open another screen. */
  arrow?: boolean;
  disabled?: boolean;
  testID?: string;
};

/** A tappable row with an icon, used in Settings and phone details. */
export function ListRow({
  icon,
  title,
  subtitle,
  onPress,
  tone = 'primary',
  arrow = false,
  disabled = false,
  testID,
}: Props) {
  const danger = tone === 'danger';
  const color = danger ? colors.danger : colors.primary;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.row,
        danger && styles.danger,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <IconBadge icon={icon} color={color} size={42} />
      <View style={styles.text}>
        <Text style={[styles.title, danger && styles.dangerText]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {arrow ? <Icon name="right" size={20} color={color} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  danger: {
    backgroundColor: colors.dangerLight,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    flex: 1,
    marginLeft: 14,
    marginRight: spacing.sm,
  },
  title: {
    ...typography.label,
  },
  dangerText: {
    color: colors.danger,
  },
  subtitle: {
    ...typography.caption,
  },
});
