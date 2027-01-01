import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import type { RootScreenProps } from '../../navigation/types';
import { useChild } from '../../parent/FamilyProvider';
import {
  FormMessage,
  PrimaryButton,
  SecondaryButton,
} from '../../shared/components';
import { spacing } from '../../theme';
import { useChildModeGate } from '../ChildModeGate';
import { InfoCard } from '../components/InfoCard';
import { TitleScreen } from '../components/TitleScreen';
import { START_FAILED, startForChild, startProblem } from '../startChild';
import { useChildMode } from '../useChildMode';

/** Before a start without any limit: says what that means. */
export function NoLimitsScreen({
  navigation,
  route,
}: RootScreenProps<'NoLimits'>) {
  const { childId } = route.params;
  const { profile } = useAuth();
  const gate = useChildModeGate();
  const child = useChild(childId);
  const { status } = useChildMode();
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);

  // The child was removed on another phone: nobody to start for.
  useEffect(() => {
    if (child === null && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [child, navigation]);

  const name =
    child?.name ??
    status?.children.find(({ id }) => id === childId)?.name ??
    'your child';

  const start = async () => {
    if (startingRef.current) {
      return;
    }
    startingRef.current = true;
    setStarting(true);
    setProblem(null);
    try {
      const result = await startForChild(profile?.uid ?? '', childId);
      if (result === 'started' || result === 'already_running') {
        gate.check();
      } else {
        const text = startProblem(result);
        setProblem(text);
        if (!text) {
          navigation.goBack(); // The setup shows what is missing.
        }
      }
    } catch {
      setProblem(START_FAILED);
    }
    startingRef.current = false;
    setStarting(false);
  };

  return (
    <TitleScreen
      testID="no-limits"
      title={`Set limits for ${name}?`}
      subtitle={`${
        name === 'your child' ? 'Your child' : name
      } has no limits yet.`}
      onBack={navigation.goBack}
    >
      <InfoCard
        tone="orange"
        icon="warning"
        title="Shorts will not be stopped"
        text="Without limits, Child mode counts Shorts and screen time but does not stop them."
      />
      <InfoCard
        tone="lavender"
        icon="shorts"
        title="Daily Shorts limit"
        text="Shorts are covered when it is reached."
      />
      <InfoCard
        tone="lavender"
        icon="clock"
        title="Daily screen time limit"
        text="Apps are covered when the time is used up."
      />
      <View style={styles.spacer} />
      <FormMessage message={problem} testID="start-problem" />
      <PrimaryButton
        testID="set-limits"
        title="Set limits"
        onPress={() => navigation.replace('Limits', { childId })}
        disabled={starting}
      />
      <SecondaryButton
        testID="start-without-limits"
        title={starting ? 'Starting…' : 'Start without limits'}
        onPress={start}
        disabled={starting}
        style={styles.second}
      />
    </TitleScreen>
  );
}

const styles = StyleSheet.create({
  spacer: {
    flexGrow: 1,
    minHeight: spacing.md,
  },
  second: {
    marginTop: 12,
  },
});
