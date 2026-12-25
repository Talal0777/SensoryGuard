import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HeroScreen, Logo, TEXT_CIRCLES } from '../../shared/components';
import { colors, spacing, typography } from '../../theme';

type Props = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  /** Shown pinned under the form, e.g. "New here? Sign up". */
  footer?: React.ReactNode;
  testID?: string;
};

/** Shared layout for login, sign-up and password reset screens. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  testID,
}: Props) {
  return (
    <HeroScreen
      testID={testID}
      keyboardAware
      circles={TEXT_CIRCLES}
      header={
        <>
          <View style={styles.logo}>
            <Logo size={40} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </>
      }
    >
      {children}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  logo: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  title: {
    ...typography.title,
    fontSize: 32,
    lineHeight: 40,
    color: colors.textOnPrimary,
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    color: colors.textOnPrimarySoft,
    marginTop: spacing.xs,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: spacing.xl,
    alignItems: 'center',
  },
});
