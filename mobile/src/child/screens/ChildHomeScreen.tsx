import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import {
  FormMessage,
  Logo,
  OrDivider,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import { useDeviceLink } from '../../pairing/useDeviceLink';
import { useHeartbeat } from '../../pairing/useHeartbeat';
import { redeemPairingCode } from '../../pairing/deviceRepository';
import { getPairingErrorMessage } from '../../pairing/pairingErrors';
import {
  isValidPairingCode,
  normalizePairingCode,
  PAIRING_CODE_LENGTH,
} from '../../pairing/pairingCode';
import { logOut } from '../../auth/authService';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';

export function ChildHomeScreen({
  navigation,
  route,
}: RootScreenProps<'ChildHome'>) {
  const link = useDeviceLink();
  const { resetRole } = useRole();
  useHeartbeat(link.status === 'linked' ? link.link : null);

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const handleResetRole = async () => {
    await logOut().catch(() => undefined);
    await resetRole();
  };

  // Guards against double taps: a second request would fail as "already used".
  const linkingRef = useRef(false);

  const submit = useCallback(async (rawCode: string) => {
    if (linkingRef.current) {
      return;
    }
    const normalized = normalizePairingCode(rawCode);
    setFormError(null);
    if (!isValidPairingCode(normalized)) {
      setCodeError(
        `Enter the ${PAIRING_CODE_LENGTH}-character code from your parent's phone.`,
      );
      return;
    }
    setCodeError(null);
    linkingRef.current = true;
    setLinking(true);
    try {
      await redeemPairingCode(normalized);
      // The device listener switches this screen to "linked".
    } catch (error) {
      setFormError(getPairingErrorMessage(error));
    } finally {
      linkingRef.current = false;
      setLinking(false);
    }
  }, []);

  // Fire-and-forget: submit() reports its own errors on screen.
  const handleLinkPress = () => {
    submit(code);
  };

  // A code arrives from the scanner screen: fill it in and link right away.
  const scannedCode = route.params?.scannedCode;
  useEffect(() => {
    if (scannedCode) {
      navigation.setParams({ scannedCode: undefined });
      setCode(scannedCode);
      submit(scannedCode);
    }
  }, [scannedCode, navigation, submit]);

  const devButton = __DEV__ ? (
    <SecondaryButton
      testID="reset-role-button"
      title="Change role (dev only)"
      onPress={handleResetRole}
      style={styles.devButton}
    />
  ) : null;

  // ------------------------------------------------------------- loading
  if (link.status === 'loading') {
    return (
      <ScreenContainer>
        <View style={styles.center} testID="child-loading">
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={[styles.subtitle, styles.centerText]}>
            Getting ready…
          </Text>
        </View>
      </ScreenContainer>
    );
  }

  // --------------------------------------------------------------- error
  if (link.status === 'error') {
    return (
      <ScreenContainer>
        <View style={styles.center} testID="child-error">
          <FormMessage message={link.message} />
          <PrimaryButton title="Try again" onPress={link.retry} />
        </View>
        {devButton}
      </ScreenContainer>
    );
  }

  // -------------------------------------------------------------- linked
  if (link.status === 'linked') {
    return (
      <ScreenContainer padded={false}>
        <ScrollView contentContainerStyle={styles.scroll} testID="child-linked">
          <View style={styles.header}>
            <Logo size={56} />
            <Text style={styles.title}>Child mode</Text>
            <Text style={styles.subtitle}>
              {`This phone is linked as ${link.link.childName}'s phone.`}
            </Text>
          </View>

          <View style={styles.linkedCard}>
            <Text style={styles.linkedTitle}>✓ Linked to your parent</Text>
            <Text style={styles.linkedText}>
              Your parent will see reports of Shorts that SensoryGuard blocks.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Coming next</Text>
            <Text style={styles.step}>• Allow the required permissions</Text>
            <Text style={styles.step}>• Turn on protection</Text>
          </View>

          <View style={styles.spacer} />
          {devButton}
        </ScrollView>
      </ScreenContainer>
    );
  }

  // ------------------------------------------------------------ unlinked
  return (
    <ScreenContainer padded={false}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scroll}
        bottomOffset={96}
        keyboardShouldPersistTaps="handled"
        testID="child-link"
      >
        <View style={styles.header}>
          <Logo size={56} />
          <Text style={styles.title}>Link to your parent</Text>
          <Text style={styles.subtitle}>
            On your parent's phone, open SensoryGuard and tap "Add child". Then
            scan the QR code they show you.
          </Text>
        </View>

        <FormMessage message={formError} testID="link-error" />

        <PrimaryButton
          testID="scan-qr-button"
          title="Scan QR code"
          onPress={() => navigation.navigate('ScanCode')}
          disabled={linking}
        />

        <OrDivider />

        <TextField
          testID="pairing-code-input"
          label="Enter the code instead"
          value={code}
          onChangeText={text => {
            setCode(text.toUpperCase());
            setCodeError(null);
          }}
          error={codeError}
          placeholder="ABC 123"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={PAIRING_CODE_LENGTH + 2}
          returnKeyType="go"
          onSubmitEditing={handleLinkPress}
          editable={!linking}
        />

        <SecondaryButton
          testID="link-button"
          title={linking ? 'Linking…' : 'Link this phone'}
          onPress={handleLinkPress}
        />

        <View style={styles.spacer} />
        {devButton}
      </KeyboardAwareScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.title,
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    marginTop: spacing.sm,
  },
  linkedCard: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.successBorder,
    backgroundColor: colors.successLight,
  },
  linkedTitle: {
    ...typography.label,
    color: colors.success,
  },
  linkedText: {
    ...typography.body,
    fontSize: 15,
    marginTop: spacing.xs,
  },
  card: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  cardTitle: {
    ...typography.label,
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  step: {
    ...typography.body,
    marginTop: spacing.xs,
  },
  spacer: {
    flex: 1,
    minHeight: spacing.lg,
  },
  devButton: {
    marginTop: spacing.md,
  },
});
