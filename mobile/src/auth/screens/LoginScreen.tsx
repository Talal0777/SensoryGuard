import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import {
  FormMessage,
  PrimaryButton,
  TextField,
  TextLink,
} from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import type { RootScreenProps } from '../../navigation/types';
import { spacing, typography } from '../../theme';
import { AuthLayout } from '../components/AuthLayout';
import { GoogleButton } from '../components/GoogleButton';
import { OrDivider } from '../../shared/components';
import { getAuthErrorMessage } from '../authErrors';
import { logInWithEmail } from '../authService';
import { useGoogleLogin } from '../useGoogleLogin';
import { validateEmail, validatePasswordPresent } from '../validation';

type FieldErrors = { email?: string | null; password?: string | null };

export function LoginScreen({ navigation }: RootScreenProps<'Login'>) {
  const { resetRole } = useRole();
  const google = useGoogleLogin();
  const passwordRef = useRef<TextInputInstance>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const busy = submitting || google.busy;

  const handleLogin = async () => {
    const next: FieldErrors = {
      email: validateEmail(email),
      password: validatePasswordPresent(password),
    };
    setErrors(next);
    setFormError(null);
    google.clearError();
    if (next.email || next.password) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await logInWithEmail(email, password);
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
      testID="login-screen"
      title="Welcome back"
      subtitle="Log in to see your children's activity and manage their protection."
      footer={
        <>
          <View style={styles.row}>
            <Text style={styles.muted}>New to SensoryGuard? </Text>
            <TextLink
              testID="go-to-signup"
              title="Create an account"
              onPress={() => navigation.navigate('SignUp')}
              disabled={busy}
            />
          </View>
          <TextLink
            testID="not-a-parent"
            title="I'm not a parent"
            onPress={resetRole}
            disabled={busy}
            style={styles.secondaryLink}
          />
        </>
      }
    >
      <FormMessage message={formError ?? google.error} testID="login-error" />

      <GoogleButton onPress={google.start} disabled={busy} />

      <OrDivider />

      <TextField
        testID="login-email"
        label="Email"
        value={email}
        onChangeText={text => {
          setEmail(text);
          setErrors(prev => ({ ...prev, email: null }));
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
        testID="login-password"
        label="Password"
        password
        value={password}
        onChangeText={text => {
          setPassword(text);
          setErrors(prev => ({ ...prev, password: null }));
        }}
        error={errors.password}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={handleLogin}
        editable={!busy}
      />

      <View style={styles.forgot}>
        <TextLink
          testID="go-to-forgot"
          title="Forgot password?"
          onPress={() => navigation.navigate('ForgotPassword', { email })}
          disabled={busy}
        />
      </View>

      <PrimaryButton
        testID="login-submit"
        title="Log in"
        onPress={handleLogin}
        loading={submitting}
        disabled={google.busy}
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
  forgot: {
    alignItems: 'flex-end',
    marginBottom: spacing.lg,
  },
  secondaryLink: {
    marginTop: spacing.md,
    fontSize: 14,
  },
});
