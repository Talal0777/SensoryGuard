import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Logo, ScreenContainer } from '../../shared/components';
import { spacing, typography } from '../../theme';

type Props = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  /** Shown pinned under the form, e.g. "New here? Sign up". */
  footer?: React.ReactNode;
  testID?: string;
};

/** Space kept between the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 96;

/** Shared layout for login, sign-up and password reset screens. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  testID,
}: Props) {
  return (
    <ScreenContainer padded={false}>
      {/* Scrolls the focused field above the keyboard, with room for the
          error text and the next button underneath it. */}
      <KeyboardAwareScrollView
        testID={testID}
        style={styles.flex}
        contentContainerStyle={styles.content}
        bottomOffset={KEYBOARD_GAP}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Logo size={48} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        {children}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAwareScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.title,
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    marginTop: spacing.xs,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: spacing.xl,
    alignItems: 'center',
  },
});
