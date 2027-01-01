import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import NativeProtection from '../../native/NativeProtection';
import { PrimaryButton, TextLink } from '../../shared/components';
import { spacing } from '../../theme';
import { useChildModeGate } from '../ChildModeGate';
import type { ChildModeScreenProps } from '../ChildModeNavigator';
import { PIN_LENGTH, PinPad } from '../components/PinPad';
import { TitleScreen } from '../components/TitleScreen';
import { WaitCard } from '../components/WaitCard';
import { TRY_FAILED, wrongTry, useWait } from '../stopTries';

/** Takes the phone back: the only way out, next to "Forgot PIN?". */
export function EnterPinScreen({
  navigation,
}: ChildModeScreenProps<'EnterPin'>) {
  const gate = useChildModeGate();
  const { waitMs, follow } = useWait();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);

  const stop = async () => {
    if (checkingRef.current || pin.length !== PIN_LENGTH) {
      return;
    }
    checkingRef.current = true;
    setChecking(true);
    setError(null);
    try {
      const attempt = await NativeProtection!.stopWithPin(pin);
      if (attempt.status === 'stopped') {
        gate.check();
      } else if (attempt.status === 'not_running') {
        gate.confirmOff();
      } else {
        follow(attempt);
        setError(wrongTry('That PIN is not right.', attempt));
      }
    } catch {
      setError(TRY_FAILED);
    }
    setPin('');
    setChecking(false);
    checkingRef.current = false;
  };

  const waiting = waitMs > 0;
  return (
    <TitleScreen
      testID="enter-pin"
      title="Are you the parent?"
      subtitle="Enter your PIN to stop Child mode."
      onBack={navigation.goBack}
    >
      {waiting ? (
        <WaitCard waitMs={waitMs} />
      ) : (
        <PinPad
          title="Enter your PIN"
          error={error}
          value={pin}
          onChange={setPin}
          disabled={checking}
        />
      )}
      <View style={styles.spacer} />
      <PrimaryButton
        testID="stop-child-mode"
        title="Stop Child mode"
        onPress={stop}
        disabled={waiting || pin.length !== PIN_LENGTH}
        loading={checking}
      />
      <View style={styles.link}>
        <TextLink
          testID="forgot-pin"
          title="Forgot PIN?"
          onPress={() => navigation.navigate('ForgotPin')}
        />
      </View>
    </TitleScreen>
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
