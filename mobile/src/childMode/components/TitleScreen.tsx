import React from 'react';
import { StyleSheet, Text } from 'react-native';
import {
  HeroScreen,
  ScreenHeader,
  TEXT_CIRCLES,
} from '../../shared/components';
import { colors, spacing, typography } from '../../theme';

type Props = {
  title: string;
  subtitle: string;
  onBack?: () => void;
  children: React.ReactNode;
  keyboardAware?: boolean;
  testID: string;
};

/** A screen with a back button, a title and one sentence in the header. */
export function TitleScreen({
  title,
  subtitle,
  onBack,
  children,
  keyboardAware,
  testID,
}: Props) {
  return (
    <HeroScreen
      testID={testID}
      circles={TEXT_CIRCLES}
      keyboardAware={keyboardAware}
      header={
        <>
          <ScreenHeader onBack={onBack} onDark />
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </>
      }
    >
      {children}
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    ...typography.title,
    color: colors.textOnPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textOnPrimarySoft,
    marginTop: spacing.xs,
  },
});
