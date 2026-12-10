import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '../../auth/AuthProvider';
import {
  FormMessage,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { ScreenHeader } from '../../shared/components/ScreenHeader';
import { formatCountdown, useNow } from '../../shared/hooks/useNow';
import { validateName } from '../../auth/validation';
import {
  createChildWithCode,
  issueNewCode,
  MAX_CHILD_NAME_LENGTH,
  subscribeToChild,
  type IssuedCode,
} from '../../pairing/familyRepository';
import {
  buildPairingQrValue,
  formatPairingCode,
} from '../../pairing/pairingCode';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';

const CREATE_ERROR =
  "Couldn't create a link code. Check your internet connection and try again.";

type Linked = { name: string; deviceModel: string | null };

export function AddChildScreen({
  navigation,
  route,
}: RootScreenProps<'AddChild'>) {
  const { profile } = useAuth();
  const parentUid = profile?.uid;
  const existing = route.params;

  const [name, setName] = useState(existing?.childName ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedCode | null>(null);
  const [linked, setLinked] = useState<Linked | null>(null);
  const now = useNow();

  const childName = existing?.childName ?? name.trim();
  const expired = issued !== null && now >= issued.expiresAtMs;

  const requestCode = useCallback(async () => {
    if (!parentUid) {
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      // A child that already exists (opened from the list, or after a code
      // expired) only needs a new code; otherwise create the child too.
      const knownChildId = existing?.childId ?? issued?.childId;
      const code = knownChildId
        ? await issueNewCode(parentUid, knownChildId, childName)
        : await createChildWithCode(parentUid, name);
      setIssued(code);
    } catch {
      setFormError(CREATE_ERROR);
    } finally {
      setBusy(false);
    }
  }, [parentUid, existing, issued, name, childName]);

  // Opened for an existing child: issue a fresh code straight away.
  useEffect(() => {
    if (existing && !issued && !busy && !formError) {
      requestCode();
    }
  }, [existing, issued, busy, formError, requestCode]);

  // Watch the child: as soon as their phone redeems the code, show success.
  const childId = issued?.childId;
  useEffect(() => {
    if (!parentUid || !childId) {
      return;
    }
    return subscribeToChild(
      parentUid,
      childId,
      child => {
        if (child?.status === 'connected') {
          setLinked({ name: child.name, deviceModel: child.deviceModel });
        }
      },
      () => undefined,
    );
  }, [parentUid, childId]);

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
            <Text style={styles.successTick}>✓</Text>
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
            <Text
              style={styles.step}
            >{`1. On ${childName}'s phone, open SensoryGuard.`}</Text>
            <Text style={styles.step}>2. Choose "I'm a child".</Text>
            <Text style={styles.step}>
              3. Scan this QR code, or type the code below.
            </Text>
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
                {`Expires in ${formatCountdown(issued.expiresAtMs - now)}`}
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
    <ScreenContainer>
      <ScreenHeader onBack={goBack} />
      <View testID="add-child-name">
        <Text style={styles.title}>Add a child</Text>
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
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: {
    ...typography.title,
    fontSize: 26,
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
    flex: 1,
  },
  steps: {
    marginTop: spacing.md,
  },
  step: {
    ...typography.body,
    fontSize: 15,
    marginTop: spacing.xs,
  },
  qrCard: {
    marginTop: spacing.lg,
    marginBottom: spacing.lg,
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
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
    fontSize: 34,
    fontWeight: '700',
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
    borderWidth: 2,
    borderColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  successTick: {
    fontSize: 44,
    fontWeight: '700',
    color: colors.success,
  },
});
