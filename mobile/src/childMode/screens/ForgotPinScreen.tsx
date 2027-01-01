import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputProps } from 'react-native';
import type { SavedAccount } from '../../auth/session';
import NativeProtection, {
  type StopAttempt,
} from '../../native/NativeProtection';
import {
  Icon,
  OrDivider,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { colors, spacing, typography } from '../../theme';
import { useChildModeGate } from '../ChildModeGate';
import type { ChildModeScreenProps } from '../ChildModeNavigator';
import { TitleScreen } from '../components/TitleScreen';
import { WaitCard } from '../components/WaitCard';
import { readAccount, stopWithPassword } from '../passwordStop';
import { cleanRecoveryCode, RECOVERY_CODE_LENGTH } from '../recoveryCode';
import { TRY_FAILED, useWait, wrongTry } from '../stopTries';
import { useScreenshotsBlocked } from '../useScreenshotsBlocked';

const PASSWORD_NEEDS_INTERNET =
  'The password could not be checked. It needs internet. Check your connection, or use the recovery code: it works without internet.';

/** The phone must not fill in the parent's saved password for the child. */
const NO_AUTOFILL: TextInputProps = {
  autoComplete: 'off',
  importantForAutofill: 'noExcludeDescendants',
  textContentType: 'none',
  spellCheck: false,
};

type Way = 'code' | 'password';

/** Stops Child mode without the PIN. The next start asks for a new one. */
export function ForgotPinScreen({
  navigation,
}: ChildModeScreenProps<'ForgotPin'>) {
  const gate = useChildModeGate();
  const { waitMs, follow } = useWait();
  const [account, setAccount] = useState<SavedAccount | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<{ way: Way; text: string } | null>(
    null,
  );
  const [checking, setChecking] = useState<Way | null>(null);
  const checkingRef = useRef(false);
  useScreenshotsBlocked();

  useEffect(() => {
    let active = true;
    readAccount().then(saved => {
      if (active) {
        setAccount(saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const attempt = async (
    way: Way,
    wrong: string,
    tryToStop: () => Promise<StopAttempt>,
  ) => {
    if (checkingRef.current) {
      return;
    }
    checkingRef.current = true;
    setChecking(way);
    setProblem(null);
    try {
      const answer = await tryToStop();
      if (answer.status === 'stopped') {
        gate.check();
      } else if (answer.status === 'not_running') {
        gate.confirmOff();
      } else {
        follow(answer);
        const text =
          answer.status === 'no_answer'
            ? PASSWORD_NEEDS_INTERNET
            : wrongTry(wrong, answer);
        setProblem(text ? { way, text } : null);
      }
    } catch {
      setProblem({ way, text: TRY_FAILED });
    }
    setChecking(null);
    checkingRef.current = false;
  };

  const submitCode = () => {
    const clean = cleanRecoveryCode(code);
    if (clean.length !== RECOVERY_CODE_LENGTH) {
      // Cannot be right, so it does not cost a try.
      setProblem({
        way: 'code',
        text: `The code has ${RECOVERY_CODE_LENGTH} letters and numbers.`,
      });
      return;
    }
    attempt('code', 'That code is not right.', () =>
      NativeProtection!.stopWithRecoveryCode(clean),
    );
  };

  const submitPassword = () => {
    if (!account || !password) {
      setProblem({ way: 'password', text: 'Enter your password.' });
      return;
    }
    attempt('password', 'That password is not right.', () =>
      stopWithPassword(account, password),
    );
  };

  return (
    <TitleScreen
      testID="forgot-pin-screen"
      title="Forgot your PIN?"
      subtitle={
        account?.hasPassword
          ? 'Use one of these. Child mode stops, and you set a new PIN next time.'
          : 'Use your recovery code. Child mode stops, and you set a new PIN next time.'
      }
      onBack={navigation.goBack}
      keyboardAware
    >
      {waitMs > 0 ? (
        <WaitCard waitMs={waitMs} />
      ) : (
        <>
          <TextField
            {...NO_AUTOFILL}
            testID="recovery-code-input"
            label="Recovery code"
            placeholder="12 letters and numbers"
            value={code}
            onChangeText={text => {
              setCode(text);
              setProblem(null);
            }}
            error={problem?.way === 'code' ? problem.text : null}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={RECOVERY_CODE_LENGTH + 8}
            returnKeyType="go"
            onSubmitEditing={submitCode}
            editable={!checking}
          />
          <PrimaryButton
            testID="use-recovery-code"
            title="Use recovery code"
            onPress={submitCode}
            loading={checking === 'code'}
            disabled={checking === 'password'}
          />
          {account?.hasPassword ? (
            <>
              <OrDivider />
              <TextField
                {...NO_AUTOFILL}
                testID="account-password-input"
                label="Account password"
                placeholder="Your SensoryGuard password"
                password
                value={password}
                onChangeText={text => {
                  setPassword(text);
                  setProblem(null);
                }}
                error={problem?.way === 'password' ? problem.text : null}
                returnKeyType="go"
                onSubmitEditing={submitPassword}
                editable={!checking}
              />
              <SecondaryButton
                testID="use-password"
                title={checking === 'password' ? 'Checking…' : 'Use password'}
                onPress={submitPassword}
                disabled={checking !== null}
              />
            </>
          ) : null}
          <View style={styles.note}>
            <Icon name="info" size={20} />
            <Text style={styles.noteText}>
              If you log in with Google, use the recovery code. We do not send
              codes by email while Child mode is on.
            </Text>
          </View>
        </>
      )}
    </TitleScreen>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row',
    marginTop: spacing.lg,
  },
  noteText: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    flex: 1,
    marginLeft: 12,
  },
});
