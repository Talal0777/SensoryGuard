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
import { sendPasswordResetCode } from '../authService';
import { validateEmail } from '../validation';

export function ForgotPasswordScreen({
  navigation,
  route,
}: RootScreenProps<'ForgotPassword'>) {
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const openCodeScreen = () =>
    navigation.navigate('EnterCode', { email: email.trim(), purpose: 'reset' });

  const checkEmail = () => {
    const error = validateEmail(email);
    setEmailError(error);
    setFormError(null);
    return error === null;
  };

  const handleSend = async () => {
    if (!checkEmail()) {
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordResetCode(email);
      openCodeScreen();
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
      subtitle="Enter your account email and we'll send you a code to set a new password."
      footer={
        <>
          <TextLink
            testID="have-code"
            title="I already have a code"
            onPress={() => {
              if (checkEmail()) {
                openCodeScreen();
              }
            }}
            disabled={submitting}
          />
          <TextLink
            testID="back-to-login"
            title="Back to log in"
            onPress={() => navigation.goBack()}
            style={styles.back}
          />
        </>
      }
    >
      <FormMessage message={formError} testID="forgot-error" />

      <TextField
        testID="forgot-email"
        label="Email"
        value={email}
        onChangeText={text => {
          setEmail(text);
          setEmailError(null);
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
        title="Send code"
        onPress={handleSend}
        loading={submitting}
        style={styles.submit}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  back: {
    marginTop: spacing.md,
    fontSize: 14,
  },
  submit: {
    marginTop: spacing.sm,
  },
});
