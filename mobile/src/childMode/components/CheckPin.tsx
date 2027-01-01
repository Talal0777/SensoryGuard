import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import NativeProtection from '../../native/NativeProtection';
import { PrimaryButton, TextLink } from '../../shared/components';
import { spacing } from '../../theme';
import { TRY_FAILED, useWait, wrongTry } from '../stopTries';
import { PIN_LENGTH, PinPad } from './PinPad';
import { WaitCard } from './WaitCard';

const explainForgotten = () =>
  Alert.alert(
    'Forgot your PIN?',
    'Log out in Settings and log in again. Child mode then asks you to set a new PIN and recovery code.',
  );

/** Asks for the PIN before it, or the recovery code, is changed. */
export function CheckPin({ onCorrect }: { onCorrect: () => void }) {
  const { waitMs, follow } = useWait();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);

  const check = async () => {
    if (checkingRef.current) {
      return;
    }
    checkingRef.current = true;
    setChecking(true);
    setError(null);
    try {
      const attempt = await NativeProtection!.checkChildModePin(pin);
      if (attempt.status === 'correct') {
        onCorrect();
        return;
      }
      follow(attempt);
      setError(wrongTry('That PIN is not right.', attempt));
    } catch {
      setError(TRY_FAILED);
    }
    setPin('');
    setChecking(false);
    checkingRef.current = false;
  };

  const waiting = waitMs > 0;
  return (
    <>
      {waiting ? (
        <WaitCard waitMs={waitMs} />
      ) : (
        <PinPad
          title="Enter your current PIN"
          error={error}
          value={pin}
          onChange={setPin}
          disabled={checking}
        />
      )}
      <View style={styles.spacer} />
      <PrimaryButton
        testID="check-pin"
        title="Continue"
        onPress={check}
        disabled={waiting || pin.length !== PIN_LENGTH}
        loading={checking}
      />
      <View style={styles.link}>
        <TextLink
          testID="forgot-current-pin"
          title="Forgot PIN?"
          onPress={explainForgotten}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  spacer: {
    flexGrow: 1,
  },
  link: {
    alignItems: 'center',
    marginTop: spacing.lg,
  },
});
