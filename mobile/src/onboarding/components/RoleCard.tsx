import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, radius, spacing, typography } from '../../theme';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  illustration: React.ReactNode;
  testID?: string;
};

/** Selectable card with an illustration and a label underneath. */
export function RoleCard({
  label,
  selected,
  onPress,
  illustration,
  testID,
}: Props) {
  return (
    <View style={styles.wrapper}>
      <Pressable
        testID={testID}
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: selected }}
        style={({ pressed }) => [
          styles.card,
          selected ? styles.cardSelected : styles.cardIdle,
          pressed && styles.cardPressed,
        ]}
      >
        {illustration}
        {selected && (
          <View
            style={styles.check}
            testID={testID ? `${testID}-check` : undefined}
          >
            <Svg width={24} height={24} viewBox="0 0 24 24">
              <Circle cx={12} cy={12} r={12} fill={colors.primary} />
              <Path
                d="M7 12.5 L10.5 16 L17 9"
                stroke={colors.white}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </Svg>
          </View>
        )}
      </Pressable>
      <Text style={[styles.label, selected && styles.labelSelected]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  cardIdle: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardSelected: {
    backgroundColor: colors.primaryLight,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  cardPressed: {
    opacity: 0.85,
  },
  check: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...typography.label,
    marginTop: spacing.md,
  },
  labelSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
});
