import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { colors, fonts, spacing, typography } from '../../theme';

type Props = {
  icon: IconName;
  value: string;
  label: string;
  testID: string;
};

/** One number with its name, in the white card on Home and the summary. */
export function Stat({ icon, value, label, testID }: Props) {
  return (
    <View style={styles.stat} accessible>
      <Icon name={icon} />
      <Text
        style={styles.value}
        numberOfLines={1}
        adjustsFontSizeToFit
        testID={testID}
      >
        {value}
      </Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
  value: {
    fontFamily: fonts.extraBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  label: {
    ...typography.caption,
    textAlign: 'center',
  },
});
