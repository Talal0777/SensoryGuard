import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { IconBadge, PastelCard, type IconName } from '../../shared/components';
import { colors, pastels, spacing, typography } from '../../theme';
import type { ChildAlert } from '../childAlerts';

const ICONS: Record<ChildAlert['key'], IconName> = {
  'protection-off': 'warning',
  'no-contact': 'phone',
  'uninstall-protection-off': 'lock',
  'usage-access-off': 'clock',
  'child-mode-off': 'warning',
  'child-mode-silent': 'phone',
};

/** One warning about a child's phone, and what to do about it. */
export function AlertCard({
  alert,
  testID,
}: {
  alert: ChildAlert;
  testID?: string;
}) {
  const tone = alert.tone === 'danger' ? 'pink' : 'orange';
  return (
    <PastelCard tone={tone} style={styles.card} testID={testID}>
      <IconBadge icon={ICONS[alert.key]} color={pastels[tone].ink} />
      <View style={styles.body}>
        <Text style={styles.title}>{alert.title}</Text>
        <Text style={styles.text}>{alert.text}</Text>
      </View>
    </PastelCard>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    marginTop: 12,
  },
  body: {
    flex: 1,
    marginLeft: 14,
  },
  title: {
    ...typography.label,
    fontSize: 17,
  },
  text: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
});
