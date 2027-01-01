import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, PastelCard } from '../../shared/components';
import {
  colors,
  radius,
  spacing,
  typography,
  type PastelName,
} from '../../theme';

type Props = {
  label: string;
  /** One short sentence under the label. */
  text?: string;
  tone: PastelName;
  selected: boolean;
  onPress: () => void;
  illustration: React.ReactNode;
  testID?: string;
};

/** Selectable card with an illustration and a label underneath. */
export function RoleCard({
  label,
  text,
  tone,
  selected,
  onPress,
  illustration,
  testID,
}: Props) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityHint={text}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.frame,
        selected && styles.frameSelected,
        pressed && styles.pressed,
      ]}
    >
      <PastelCard tone={tone} style={styles.card}>
        {illustration}
        <Text style={styles.label}>{label}</Text>
        {text ? <Text style={styles.text}>{text}</Text> : null}
      </PastelCard>
      {selected ? (
        <View
          style={styles.check}
          testID={testID ? `${testID}-check` : undefined}
        >
          <Icon name="check" size={17} color={colors.white} strokeWidth={3} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
    borderWidth: 3,
    borderColor: 'transparent',
    borderRadius: radius.xl + 6,
    padding: 3,
  },
  frameSelected: {
    borderColor: colors.primary,
  },
  pressed: {
    opacity: 0.85,
  },
  card: {
    // Both cards are as high as the one with more text.
    flexGrow: 1,
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  check: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...typography.label,
    fontSize: 17,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  text: {
    ...typography.caption,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: 'center',
    marginTop: 2,
  },
});
