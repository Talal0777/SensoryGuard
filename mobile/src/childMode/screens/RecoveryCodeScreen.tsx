import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import type { RootScreenProps } from '../../navigation/types';
import NativeProtection from '../../native/NativeProtection';
import {
  FormMessage,
  IconBadge,
  PastelCard,
  PrimaryButton,
  type IconName,
} from '../../shared/components';
import { colors, fonts, spacing, typography } from '../../theme';
import { CheckPin } from '../components/CheckPin';
import { TitleScreen } from '../components/TitleScreen';
import { formatRecoveryCode } from '../recoveryCode';
import { setCodeUnseen } from '../unseenCode';
import { useScreenshotsBlocked } from '../useScreenshotsBlocked';

/** Shows a new recovery code, once. It is never saved or sent by the app. */
export function RecoveryCodeScreen({
  navigation,
  route,
}: RootScreenProps<'RecoveryCode'>) {
  const [allowed, setAllowed] = useState(route.params.mode === 'first');
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const creating = useRef(false);

  useScreenshotsBlocked();

  const create = useCallback(async () => {
    if (creating.current) {
      return;
    }
    creating.current = true;
    setFailed(false);
    try {
      // Before the code is made: from then on the old one does not work.
      await setCodeUnseen(true);
      setCode(await NativeProtection!.createRecoveryCode());
    } catch {
      setFailed(true);
    }
    creating.current = false;
  }, []);

  useEffect(() => {
    if (allowed) {
      create();
    }
  }, [allowed, create]);

  usePreventRemove(code !== null && !done, ({ data }) =>
    Alert.alert(
      'Have you written it down?',
      'This code is shown only once. If you leave now, you need a new code before the next start.',
      [
        { text: 'Stay here', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () => navigation.dispatch(data.action),
        },
      ],
    ),
  );

  useEffect(() => {
    if (done) {
      navigation.goBack();
    }
  }, [done, navigation]);

  const confirm = async () => {
    await setCodeUnseen(false).catch(() => undefined);
    setDone(true);
  };

  return (
    <TitleScreen
      testID="recovery-code"
      title={allowed ? 'Save your recovery code' : 'New recovery code'}
      subtitle="If you forget your PIN, this code stops Child mode."
      onBack={navigation.goBack}
    >
      {!allowed ? (
        <CheckPin onCorrect={() => setAllowed(true)} />
      ) : (
        <>
          {code ? (
            <PastelCard tone="lavender" style={styles.codeCard}>
              <Text style={styles.codeLabel}>Your recovery code</Text>
              <Text
                style={styles.code}
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLabel={code.split('').join(' ')}
                testID="recovery-code-value"
              >
                {formatRecoveryCode(code)}
              </Text>
            </PastelCard>
          ) : failed ? (
            <FormMessage
              message="The code could not be made. Please try again."
              testID="recovery-code-error"
            />
          ) : (
            <ActivityIndicator color={colors.primary} style={styles.loader} />
          )}
          <Point
            icon="edit"
            title="Write it on paper"
            text="Keep it where your child will not find it."
          />
          <Point
            icon="warning"
            title="Shown only once"
            text="You can make a new code later in Settings."
          />
          <Point
            icon="lock"
            title="We never send it by email"
            text="Your child could read your email on this phone."
          />
          <View style={styles.spacer} />
          {failed ? (
            <PrimaryButton
              testID="recovery-code-retry"
              title="Try again"
              onPress={create}
            />
          ) : (
            <PrimaryButton
              testID="recovery-code-done"
              title="I have written it down"
              onPress={confirm}
              disabled={!code || done}
            />
          )}
        </>
      )}
    </TitleScreen>
  );
}

function Point({
  icon,
  title,
  text,
}: {
  icon: IconName;
  title: string;
  text: string;
}) {
  return (
    <View style={styles.point} accessible>
      <IconBadge icon={icon} background={colors.primaryLight} size={42} />
      <View style={styles.pointBody}>
        <Text style={styles.pointTitle}>{title}</Text>
        <Text style={styles.pointText}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  codeCard: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    marginBottom: spacing.lg,
  },
  codeLabel: {
    ...typography.caption,
    fontSize: 14,
    color: colors.textPrimary,
  },
  code: {
    fontFamily: fonts.extraBold,
    fontSize: 28,
    lineHeight: 40,
    letterSpacing: 1,
    color: colors.primary,
  },
  loader: {
    marginVertical: spacing.xl,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  pointBody: {
    flex: 1,
    marginLeft: 14,
  },
  pointTitle: {
    ...typography.label,
  },
  pointText: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
  },
  spacer: {
    flexGrow: 1,
  },
});
