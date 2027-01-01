import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, IconBadge } from '../../shared/components';
import { colors, radius, spacing, typography } from '../../theme';

/** The way to Child mode, on Home. */
export function GivePhoneCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      testID="give-phone-card"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Give phone to child, Start Child mode on this phone"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <IconBadge icon="phone" />
      <View style={styles.body}>
        <Text style={styles.title}>Give phone to child</Text>
        <Text style={styles.text}>Start Child mode on this phone</Text>
      </View>
      <Icon name="right" size={20} color={colors.textOnPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 76,
    marginBottom: 12,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
  },
  pressed: {
    backgroundColor: colors.primaryPressed,
  },
  body: {
    flex: 1,
    marginHorizontal: 14,
  },
  title: {
    ...typography.label,
    fontSize: 17,
    color: colors.textOnPrimary,
  },
  text: {
    ...typography.caption,
    fontSize: 14,
    color: colors.textOnPrimarySoft,
  },
});
