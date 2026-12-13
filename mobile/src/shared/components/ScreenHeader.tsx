import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme';

type Props = {
  title?: string;
  onBack?: () => void;
  backLabel?: string;
};

/** Simple top bar with a "Back" button and an optional title. */
export function ScreenHeader({ title, onBack, backLabel = 'Back' }: Props) {
  return (
    <View style={styles.row}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          hitSlop={12}
          testID="header-back"
        >
          <Text style={styles.back}>{`‹ ${backLabel}`}</Text>
        </Pressable>
      ) : null}
      {title ? <Text style={styles.title}>{title}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  back: {
    ...typography.label,
    color: colors.primary,
    fontSize: 17,
  },
  title: {
    ...typography.label,
    marginLeft: spacing.md,
  },
});
