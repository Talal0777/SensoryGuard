import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { IconBadge, PastelCard, type IconName } from '../../shared/components';
import {
  colors,
  pastels,
  spacing,
  typography,
  type PastelName,
} from '../../theme';

type Props = {
  tone: PastelName;
  icon: IconName;
  title?: string;
  text: string;
  children?: React.ReactNode;
  testID?: string;
};

/** A card that tells one thing: an icon, a title and a sentence. */
export function InfoCard({ tone, icon, title, text, children, testID }: Props) {
  return (
    <PastelCard tone={tone} style={styles.card} testID={testID}>
      <View style={styles.row}>
        <IconBadge icon={icon} color={pastels[tone].ink} />
        <View style={styles.body}>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          <Text style={styles.text}>{text}</Text>
        </View>
      </View>
      {children}
    </PastelCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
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
    fontSize: 15,
    lineHeight: 21,
    color: colors.textPrimary,
    marginTop: spacing.xs / 2,
  },
});
