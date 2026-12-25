import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { IconBadge, PastelCard, PrimaryButton } from '../../shared/components';
import { spacing, typography } from '../../theme';

type Props = {
  childName: string;
  onShowCode: () => void;
};

/** For a child without a phone: explains linking and opens the code. */
export function LinkPhoneCard({ childName, onShowCode }: Props) {
  return (
    <PastelCard tone="lavender" style={styles.card} testID="link-phone-card">
      <IconBadge icon="phone" />
      <Text style={styles.title}>{`Link ${childName}'s phone`}</Text>
      <Text style={styles.text}>
        {`Show the link code and scan it with ${childName}'s phone to start protecting it.`}
      </Text>
      <PrimaryButton
        testID="show-code-button"
        title="Show link code"
        onPress={onShowCode}
        style={styles.button}
      />
    </PastelCard>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.screen,
  },
  title: {
    ...typography.heading,
    marginTop: spacing.md,
  },
  text: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.xs,
  },
  button: {
    marginTop: spacing.md,
  },
});
