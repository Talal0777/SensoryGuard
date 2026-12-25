import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme';
import { Icon } from './Icon';

type Props = {
  title?: string;
  onBack?: () => void;
  /** White button and title, for navy headers. */
  onDark?: boolean;
};

const BUTTON_SIZE = 44;

/** Top bar with a round back button and an optional centred title. */
export function ScreenHeader({ title, onBack, onDark = false }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.side}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            testID="header-back"
            style={({ pressed }) => [
              styles.back,
              onDark && styles.backOnDark,
              pressed && styles.pressed,
            ]}
          >
            <Icon name="left" strokeWidth={2.4} />
          </Pressable>
        ) : null}
      </View>
      {title ? (
        <Text
          style={[styles.title, onDark && styles.titleOnDark]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {title}
        </Text>
      ) : null}
      <View style={styles.side} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: BUTTON_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  side: {
    width: BUTTON_SIZE,
  },
  back: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backOnDark: {
    backgroundColor: colors.white,
  },
  pressed: {
    opacity: 0.7,
  },
  title: {
    ...typography.heading,
    flex: 1,
    textAlign: 'center',
    marginHorizontal: spacing.sm,
  },
  titleOnDark: {
    color: colors.textOnPrimary,
  },
});
