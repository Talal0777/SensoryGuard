import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import {
  FormMessage,
  PrimaryButton,
  TextField,
  TextLink,
} from '../../shared/components';
import type { RootScreenProps } from '../../navigation/types';
import { spacing, typography } from '../../theme';
import { AuthLayout } from '../components/AuthLayout';
import { GoogleButton } from '../components/GoogleButton';
import { OrDivider } from '../../shared/components';
import { getAuthErrorMessage } from '../authErrors';
import { signUpWithEmail } from '../authService';
import { useGoogleLogin } from '../useGoogleLogin';
import {
  MIN_PASSWORD_LENGTH,
  validateEmail,
  validateName,
  validateNewPassword,
  validatePasswordMatch,
} from '../validation';

type FieldErrors = {
  name?: string | null;
  email?: string | null;
  password?: string | null;
  confirm?: string | null;
};

export function SignUpScreen({ navigation }: RootScreenProps<'SignUp'>) {
  const google = useGoogleLogin();
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const busy = submitting || google.busy;

  const clearField = (field: keyof FieldErrors) =>
    setErrors(prev => ({ ...prev, [field]: null }));

  const handleSignUp = async () => {
    const next: FieldErrors = {
      name: validateName(name),
      email: validateEmail(email),
      password: validateNewPassword(password),
      confirm: validatePasswordMatch(password, confirm),
    };
    setErrors(next);
    setFormError(null);
    google.clearError();
    if (next.name || next.email || next.password || next.confirm) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUpWithEmail(name, email, password);
      if (result === 'code-sent') {
        setSubmitting(false);
        navigation.navigate('EnterCode', {
          email: email.trim(),
          purpose: 'signup',
        });
      }
      // Signed in: the auth listener switches to the parent home screen.
    } catch (e) {
      setFormError(getAuthErrorMessage(e));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      testID="signup-screen"
      title="Create your account"
      subtitle="You'll use this account to link your children's phones, see their activity and set limits."
      footer={
        <View style={styles.row}>
          <Text style={styles.muted}>Already have an account? </Text>
          <TextLink
            testID="go-to-login"
            title="Log in"
            onPress={() => navigation.goBack()}
            disabled={busy}
          />
        </View>
      }
    >
      <FormMessage message={formError ?? google.error} testID="signup-error" />

      <GoogleButton onPress={google.start} disabled={busy} />

      <OrDivider />

      <TextField
        testID="signup-name"
        label="Full name"
        value={name}
        onChangeText={text => {
          setName(text);
          clearField('name');
        }}
        error={errors.name}
        placeholder="e.g. Ayesha Khan"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        editable={!busy}
      />
      <TextField
        ref={emailRef}
        testID="signup-email"
        label="Email"
        value={email}
        onChangeText={text => {
          setEmail(text);
          clearField('email');
        }}
        error={errors.email}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!busy}
      />
      <TextField
        ref={passwordRef}
        testID="signup-password"
        label="Password"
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
        testID="signup-confirm"
        label="Confirm password"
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
        onSubmitEditing={handleSignUp}
        editable={!busy}
      />

      <PrimaryButton
        testID="signup-submit"
        title="Create account"
        onPress={handleSignUp}
        loading={submitting}
        disabled={google.busy}
        style={styles.submit}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  muted: {
    ...typography.body,
    fontSize: 15,
  },
  submit: {
    marginTop: spacing.sm,
  },
});
