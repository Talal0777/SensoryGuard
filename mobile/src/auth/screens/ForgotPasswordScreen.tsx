import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  FormMessage,
  PrimaryButton,
  TextField,
  TextLink,
} from '../../shared/components';
import type { RootScreenProps } from '../../navigation/types';
import { spacing } from '../../theme';
import { AuthLayout } from '../components/AuthLayout';
import { getAuthErrorMessage } from '../authErrors';
import { sendPasswordReset } from '../authService';
import { validateEmail } from '../validation';

export function ForgotPasswordScreen({
  navigation,
  route,
}: RootScreenProps<'ForgotPassword'>) {
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSend = async () => {
    const error = validateEmail(email);
    setEmailError(error);
    setFormError(null);
    if (error) {
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (e) {
      setFormError(getAuthErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      testID="forgot-screen"
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a link to set a new password."
      footer={
        <TextLink
          testID="back-to-login"
          title="Back to log in"
          onPress={() => navigation.goBack()}
        />
      }
    >
      <FormMessage message={formError} testID="forgot-error" />
      <FormMessage
        tone="success"
        testID="forgot-success"
        message={
          sent
            ? `If an account exists for ${email.trim()}, a reset link is on its way. Check your inbox and spam folder.`
            : null
        }
      />

      <TextField
        testID="forgot-email"
        label="Email"
        value={email}
        onChangeText={text => {
          setEmail(text);
          setEmailError(null);
          setSent(false);
        }}
        error={emailError}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={handleSend}
        editable={!submitting}
      />

      <PrimaryButton
        testID="forgot-submit"
        title={sent ? 'Send again' : 'Send reset link'}
        onPress={handleSend}
        loading={submitting}
        style={styles.submit}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  submit: {
    marginTop: spacing.sm,
  },
});
