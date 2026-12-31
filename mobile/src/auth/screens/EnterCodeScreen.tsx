import React, { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance } from 'react-native';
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
import {
  confirmSignUp,
  resetPassword,
  sendPasswordResetCode,
  sendSignUpCode,
} from '../authService';
import { useCountdown } from '../useCountdown';
import {
  EMAIL_CODE_LENGTH,
  MIN_PASSWORD_LENGTH,
  validateEmailCode,
  validateNewPassword,
  validatePasswordMatch,
} from '../validation';

type FieldErrors = {
  code?: string | null;
  password?: string | null;
  confirm?: string | null;
};

/** Supabase sends at most one email a minute to the same address. */
const RESEND_AFTER_SECONDS = 60;

/**
 * The parent types the code from their email, to finish a sign-up or to set a
 * new password. Both end with the parent logged in.
 */
export function EnterCodeScreen({
  navigation,
  route,
}: RootScreenProps<'EnterCode'>) {
  const { email, purpose } = route.params;
  const isReset = purpose === 'reset';
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [waitSeconds, restartWait] = useCountdown(RESEND_AFTER_SECONDS);

  const busy = submitting || resending;

  const clearField = (field: keyof FieldErrors) =>
    setErrors(prev => ({ ...prev, [field]: null }));

  const handleSubmit = async () => {
    if (busy) {
      return;
    }
    const next: FieldErrors = {
      code: validateEmailCode(code),
      password: isReset ? validateNewPassword(password) : null,
      confirm: isReset ? validatePasswordMatch(password, confirm) : null,
    };
    setErrors(next);
    setFormError(null);
    setResent(false);
    if (next.code || next.password || next.confirm) {
      return;
    }

    setSubmitting(true);
    try {
      if (isReset) {
        await resetPassword(email, code, password);
      } else {
        await confirmSignUp(email, code);
      }
      // The auth listener switches to the parent home screen.
    } catch (e) {
      setFormError(getAuthErrorMessage(e));
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setFormError(null);
    setResent(false);
    setResending(true);
    try {
      await (isReset ? sendPasswordResetCode(email) : sendSignUpCode(email));
      setResent(true);
      setCode('');
      restartWait();
    } catch (e) {
      setFormError(getAuthErrorMessage(e));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      testID="code-screen"
      title={isReset ? 'Set a new password' : 'Check your email'}
      subtitle={
        isReset
          ? `If an account exists for ${email}, we sent it a ${EMAIL_CODE_LENGTH}-digit code. Check your spam folder too.`
          : `We sent a ${EMAIL_CODE_LENGTH}-digit code to ${email}. Check your spam folder too.`
      }
      footer={
        <>
          <TextLink
            testID="code-resend"
            title={
              waitSeconds > 0
                ? `Send a new code in ${waitSeconds} s`
                : 'Send a new code'
            }
            onPress={handleResend}
            disabled={busy || waitSeconds > 0}
          />
          <TextLink
            testID="code-back"
            title="Use a different email"
            onPress={() => navigation.goBack()}
            disabled={busy}
            style={styles.back}
          />
        </>
      }
    >
      <FormMessage message={formError} testID="code-error" />
      <FormMessage
        tone="success"
        testID="code-resent"
        message={resent ? 'A new code is on its way.' : null}
      />

      <TextField
        testID="code-input"
        label="Code from your email"
        value={code}
        onChangeText={text => {
          setCode(text.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH));
          clearField('code');
        }}
        error={errors.code}
        placeholder="123456"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        returnKeyType={isReset ? 'next' : 'go'}
        onSubmitEditing={
          isReset ? () => passwordRef.current?.focus() : handleSubmit
        }
        editable={!busy}
      />
      {isReset ? (
        <>
          <TextField
            ref={passwordRef}
            testID="code-password"
            label="New password"
            password
            value={password}
            onChangeText={text => {
              setPassword(text);
              clearField('password');
            }}
            error={errors.password}
            hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
            editable={!busy}
          />
          <TextField
            ref={confirmRef}
            testID="code-confirm"
            label="Confirm new password"
            password
            value={confirm}
            onChangeText={text => {
              setConfirm(text);
              clearField('confirm');
            }}
            error={errors.confirm}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            editable={!busy}
          />
        </>
      ) : null}

      <PrimaryButton
        testID="code-submit"
        title={isReset ? 'Save and log in' : 'Confirm email'}
        onPress={handleSubmit}
        loading={submitting}
        disabled={resending}
        style={styles.submit}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  submit: {
    marginTop: spacing.sm,
  },
  back: {
    marginTop: spacing.md,
    fontSize: 14,
  },
});
