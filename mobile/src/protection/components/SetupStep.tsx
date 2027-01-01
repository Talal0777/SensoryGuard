import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../shared/components';
import { colors, fonts, radius, spacing, typography } from '../../theme';

type Props = {
  number: number;
  title: string;
  text: string;
  done: boolean;
  testID: string;
  /** The button, while the step is not done. */
  children: React.ReactNode;
};

/** One numbered step of a setup, green with a check once it is done. */
export function SetupStep({
  number,
  title,
  text,
  done,
  testID,
  children,
}: Props) {
  return (
    <View style={[styles.step, done && styles.stepDone]} testID={testID}>
      <View style={[styles.badge, done && styles.badgeDone]}>
        {done ? (
          <Icon name="check" size={18} color={colors.white} strokeWidth={3} />
        ) : (
          <Text style={styles.badgeText} maxFontSizeMultiplier={1.2}>
            {number}
          </Text>
        )}
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>{title}</Text>
        {done ? (
          <Text style={styles.doneText} testID={`${testID}-done`}>
            Done
          </Text>
        ) : (
          <>
            <Text style={styles.caption}>{text}</Text>
            {children}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    flexDirection: 'row',
    marginTop: 12,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.peachLight,
  },
  stepDone: {
    backgroundColor: colors.successLight,
  },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  badgeDone: {
    backgroundColor: colors.success,
  },
  badgeText: {
    fontFamily: fonts.extraBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.primary,
  },
  body: {
    flex: 1,
  },
  title: {
    ...typography.label,
    marginTop: 5,
  },
  doneText: {
    ...typography.caption,
    fontFamily: fonts.semiBold,
    color: colors.success,
  },
  caption: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
});
