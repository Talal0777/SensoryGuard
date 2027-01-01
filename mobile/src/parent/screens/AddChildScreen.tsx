import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import QRCode from 'react-native-qrcode-svg';
import {
  FormMessage,
  Icon,
  IconBadge,
  PrimaryButton,
  ScreenContainer,
  ScreenHeader,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { formatCountdown, useNow } from '../../shared/hooks/useNow';
import { validateName } from '../../auth/validation';
import { MAX_CHILD_NAME_LENGTH, newChildId } from '../../family/familyApi';
import type { IssuedCode } from '../../family/types';
import {
  buildPairingQrValue,
  formatPairingCode,
  PAIRING_CODE_TTL_MS,
} from '../../pairing/pairingCode';
import type { RootScreenProps } from '../../navigation/types';
import { useFamily, useFamilyStore } from '../FamilyProvider';
import {
  colors,
  fonts,
  radius,
  shadows,
  spacing,
  typography,
} from '../../theme';

const CREATE_ERROR =
  "Couldn't create a link code. Check your internet connection and try again.";

const TOO_MANY_ERROR =
  'You have reached the most children one account can have. Remove one to add another.';

/** While waiting for the child's phone, in case a live update gets lost. */
const WAITING_REFRESH_MS = 5 * 1000;

function createErrorMessage(error: unknown): string {
  const { message } = (error ?? {}) as { message?: string };
  return message === 'too_many_children' ? TOO_MANY_ERROR : CREATE_ERROR;
}

export function AddChildScreen({
  navigation,
  route,
}: RootScreenProps<'AddChild'>) {
  const family = useFamilyStore();
  const { children } = useFamily();
  const existing = route.params;

  const [name, setName] = useState(existing?.childName ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCode | null>(null);
  /** The new child, once asked for. Kept, so a retry adds nobody twice. */
  const requested = useRef<{ childId: string; name: string } | null>(null);
  const now = useNow();

  const childName = existing?.childName ?? name.trim();
  const expired = issued !== null && now >= issued.expiresAtMs;

  const childId = existing?.childId ?? issued?.childId;
  // True as soon as the child's phone has used the code.
  const linked = children.find(
    child => child.id === childId && child.status === 'connected',
  );

  const requestCode = useCallback(async () => {
    setFormError(null);
    setBusy(true);
    try {
      if (childId) {
        // The child exists (opened from the list, or its code expired).
        setIssued(await family.issueCode(childId));
        return;
      }
      const earlier = requested.current;
      const child = {
        childId: earlier?.childId ?? newChildId(),
        name: name.trim(),
      };
      // Keeps the first name: that is the one a lost request may have saved.
      requested.current = earlier ?? child;
      const code = await family.createChild(child.childId, child.name);
      if (earlier && earlier.name !== child.name) {
        // The first try did arrive, with the name as it was then.
        await family.updateChild(child.childId, { name: child.name });
      }
      setIssued(code);
    } catch (error) {
      setFormError(createErrorMessage(error));
      family.refresh(); // The phone may have been linked meanwhile.
    } finally {
      setBusy(false);
    }
  }, [family, childId, name]);

  // Opened for an existing child: issue a fresh code straight away.
  useEffect(() => {
    if (existing && !issued && !busy && !formError) {
      requestCode();
    }
  }, [existing, issued, busy, formError, requestCode]);

  const waiting = issued !== null && !expired && !linked;
  useEffect(() => {
    if (!waiting) {
      return undefined;
    }
    const timer = setInterval(family.refresh, WAITING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [waiting, family]);

  const handleCreate = () => {
    const error = validateName(name);
    setNameError(error);
    if (!error) {
      requestCode();
    }
  };

  const goBack = () => navigation.goBack();

  // ---------------------------------------------------------------- success
  if (linked) {
    return (
      <ScreenContainer>
        <View style={styles.center} testID="add-child-linked">
          <View style={styles.successBadge}>
            <Icon
              name="check"
              size={48}
              color={colors.success}
              strokeWidth={2.6}
            />
          </View>
          <Text style={styles.title}>{`${linked.name}'s phone is linked`}</Text>
          <Text style={[styles.subtitle, styles.centerText]}>
            {linked.deviceModel
              ? `${linked.deviceModel} is now connected to your account.`
              : 'The phone is now connected to your account.'}
          </Text>
        </View>
        <PrimaryButton testID="add-child-done" title="Done" onPress={goBack} />
      </ScreenContainer>
    );
  }

  // ----------------------------------------------------------- code + QR
  if (issued) {
    return (
      <ScreenContainer padded={false}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          testID="add-child-code"
        >
          <ScreenHeader onBack={goBack} />
          <Text style={styles.title}>{`Link ${childName}'s phone`}</Text>

          <View style={styles.steps}>
            <Step
              number={1}
              text={`On ${childName}'s phone, open SensoryGuard.`}
            />
            <Step
              number={2}
              text={'Choose "Supervise other devices", then "I\'m a child".'}
            />
            <Step
              number={3}
              text="Scan this QR code, or type the code below."
            />
          </View>

          <View style={[styles.qrCard, expired && styles.qrExpired]}>
            {expired ? (
              <View style={styles.expiredBox} testID="code-expired">
                <Text style={styles.expiredTitle}>Code expired</Text>
                <Text style={[styles.subtitle, styles.centerText]}>
                  Codes last 10 minutes. Get a new one to continue.
                </Text>
              </View>
            ) : (
              <QRCode
                value={buildPairingQrValue(issued.code)}
                size={200}
                color={colors.textPrimary}
                backgroundColor={colors.white}
                testID="pairing-qr"
              />
            )}
            <Text
              style={[styles.code, expired && styles.codeExpired]}
              testID="pairing-code"
              accessibilityLabel={`Code ${issued.code.split('').join(' ')}`}
            >
              {formatPairingCode(issued.code)}
            </Text>
            {!expired ? (
              <Text style={styles.expiry} testID="code-countdown">
                {`Expires in ${formatCountdown(
                  // The clock ticks once a second, so it can lag a little.
                  Math.min(PAIRING_CODE_TTL_MS, issued.expiresAtMs - now),
                )}`}
              </Text>
            ) : null}
          </View>

          <FormMessage message={formError} />

          {expired ? (
            <PrimaryButton
              testID="new-code-button"
              title="Get a new code"
              onPress={requestCode}
              loading={busy}
            />
          ) : (
            <View style={styles.waiting} testID="waiting-for-child">
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.waitingText}>
                {`Waiting for ${childName}'s phone…`}
              </Text>
            </View>
          )}

          <SecondaryButton
            title="Finish later"
            onPress={goBack}
            style={styles.later}
          />
        </ScrollView>
      </ScreenContainer>
    );
  }

  // -------------------------------------- existing child: loading the code
  if (existing) {
    return (
      <ScreenContainer>
        <ScreenHeader onBack={goBack} />
        {formError ? (
          <>
            <FormMessage message={formError} />
            <PrimaryButton
              title="Try again"
              onPress={requestCode}
              loading={busy}
            />
          </>
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        )}
      </ScreenContainer>
    );
  }

  // -------------------------------------------------------- name entry
  return (
    <ScreenContainer padded={false}>
      {/* Keeps the button above the keyboard. */}
      <KeyboardAvoidingView
        style={styles.nameScreen}
        behavior="padding"
        automaticOffset
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader onBack={goBack} />
          <View testID="add-child-name">
            <IconBadge icon="user" size={64} background={colors.primaryLight} />
            <Text style={[styles.title, styles.nameTitle]}>Add a child</Text>
            <Text style={styles.subtitle}>
              Enter your child's name. You'll get a QR code to scan with their
              phone.
            </Text>
            <View style={styles.form}>
              <FormMessage message={formError} />
              <TextField
                testID="child-name-input"
                label="Child's name"
                value={name}
                onChangeText={text => {
                  setName(text);
                  setNameError(null);
                }}
                error={nameError}
                placeholder="e.g. Ali"
                autoCapitalize="words"
                maxLength={MAX_CHILD_NAME_LENGTH}
                returnKeyType="go"
                onSubmitEditing={handleCreate}
                editable={!busy}
              />
            </View>
          </View>
          <View style={styles.spacer} />
          <PrimaryButton
            testID="create-code-button"
            title="Get link code"
            onPress={handleCreate}
            loading={busy}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

function Step({ number, text }: { number: number; text: string }) {
  return (
    <View style={styles.step} accessible>
      <View style={styles.stepBadge}>
        <Text style={styles.stepNumber} maxFontSizeMultiplier={1.2}>
          {number}
        </Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nameScreen: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.md,
  },
  title: {
    ...typography.title,
  },
  nameTitle: {
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    marginTop: spacing.sm,
  },
  centerText: {
    textAlign: 'center',
  },
  form: {
    marginTop: spacing.xl,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
  steps: {
    marginTop: spacing.md,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  stepBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
    marginRight: 12,
  },
  stepNumber: {
    fontFamily: fonts.extraBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.primary,
  },
  stepText: {
    ...typography.body,
    fontSize: 15,
    flex: 1,
  },
  qrCard: {
    marginTop: spacing.lg,
    marginBottom: spacing.lg,
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  qrExpired: {
    backgroundColor: colors.surface,
  },
  expiredBox: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  expiredTitle: {
    ...typography.heading,
    color: colors.danger,
  },
  code: {
    marginTop: spacing.lg,
    fontFamily: fonts.extraBold,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: 6,
    color: colors.textPrimary,
  },
  codeExpired: {
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  expiry: {
    ...typography.caption,
    marginTop: spacing.xs,
  },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
  },
  waitingText: {
    ...typography.body,
    marginLeft: spacing.sm,
  },
  later: {
    marginTop: spacing.md,
  },
  loader: {
    marginTop: spacing.xxl,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.successLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
});
