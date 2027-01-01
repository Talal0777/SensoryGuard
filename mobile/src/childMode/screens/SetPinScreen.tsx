import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import type { RootScreenProps } from '../../navigation/types';
import NativeProtection from '../../native/NativeProtection';
import { PrimaryButton } from '../../shared/components';
import { CheckPin } from '../components/CheckPin';
import { PIN_LENGTH, PinPad } from '../components/PinPad';
import { TitleScreen } from '../components/TitleScreen';

type Step = 'current' | 'choose' | 'repeat';

/** "111111", "123456" and "654321": the first ones a child would try. */
export function isEasyPin(pin: string): boolean {
  const digits = [...pin].map(Number);
  return [0, 1, -1].some(step =>
    digits.every(
      (digit, index) => index === 0 || digit - digits[index - 1] === step,
    ),
  );
}

/** Sets the first PIN, or a new one after asking for the current PIN. */
export function SetPinScreen({ navigation, route }: RootScreenProps<'SetPin'>) {
  const change = route.params.mode === 'change';
  const [step, setStep] = useState<Step>(change ? 'current' : 'choose');
  const [first, setFirst] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const startAgain = (problem: string | null) => {
    setStep('choose');
    setFirst('');
    setPin('');
    setError(problem);
  };

  const save = async () => {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const result = await NativeProtection!
      .setChildModePin(pin)
      .catch(() => 'not_saved' as const);
    savingRef.current = false;
    setSaving(false);
    if (result !== 'saved') {
      setError('The PIN could not be saved. Please try again.');
      return;
    }
    if (change) {
      navigation.goBack();
      Alert.alert('PIN changed', 'Use the new PIN to stop Child mode.');
    } else {
      navigation.replace('RecoveryCode', { mode: 'first' });
    }
  };

  const next = () => {
    if (step === 'choose') {
      if (isEasyPin(pin)) {
        startAgain('That PIN is easy to guess. Choose another one.');
        return;
      }
      setFirst(pin);
      setPin('');
      setError(null);
      setStep('repeat');
    } else if (pin === first) {
      save();
    } else {
      startAgain('The two PINs were different. Try again.');
    }
  };

  return (
    <TitleScreen
      testID="set-pin"
      title={change ? 'Change your PIN' : 'Set a Child mode PIN'}
      subtitle="You need it to take your phone back. Don't use your phone's own PIN."
      onBack={() =>
        step === 'repeat' ? startAgain(null) : navigation.goBack()
      }
    >
      {step === 'current' ? (
        <CheckPin onCorrect={() => setStep('choose')} />
      ) : (
        <>
          <PinPad
            title={step === 'choose' ? 'Choose 6 numbers' : 'Type it again'}
            note={
              step === 'choose'
                ? 'Only you should know it.'
                : 'To be sure it is right.'
            }
            error={error}
            value={pin}
            onChange={setPin}
            disabled={saving}
          />
          <View style={styles.spacer} />
          <PrimaryButton
            testID="pin-continue"
            title="Continue"
            onPress={next}
            disabled={pin.length !== PIN_LENGTH}
            loading={saving}
          />
        </>
      )}
    </TitleScreen>
  );
}

const styles = StyleSheet.create({
  spacer: {
    flexGrow: 1,
  },
});
