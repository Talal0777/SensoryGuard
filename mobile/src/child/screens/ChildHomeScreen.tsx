import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  ChildAvatar,
  FormMessage,
  HeroScreen,
  IconBadge,
  Logo,
  OrDivider,
  PastelCard,
  PrimaryButton,
  ScreenContainer,
  ScreenHeader,
  SecondaryButton,
  StatusPill,
  TEXT_CIRCLES,
  TextField,
} from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import { useDeviceLink } from '../../pairing/useDeviceLink';
import { useHeartbeat } from '../../pairing/useHeartbeat';
import { ProtectionSetup } from '../components/ProtectionSetup';
import { redeemPairingCode } from '../../pairing/deviceRepository';
import { getPairingErrorMessage } from '../../pairing/pairingErrors';
import {
  isValidPairingCode,
  normalizePairingCode,
  PAIRING_CODE_LENGTH,
} from '../../pairing/pairingCode';
import { logOut } from '../../auth/authService';
import type { RootScreenProps } from '../../navigation/types';
import { colors, spacing, typography } from '../../theme';

export function ChildHomeScreen({
  navigation,
  route,
}: RootScreenProps<'ChildHome'>) {
  const link = useDeviceLink();
  const { resetRole } = useRole();
  useHeartbeat(
    link.status === 'linked'
      ? link.link
      : link.status === 'unlinked'
      ? null
      : undefined,
  );

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const handleResetRole = useCallback(async () => {
    await logOut().catch(() => undefined);
    await resetRole();
  }, [resetRole]);

  // Before this phone is linked, "back" (button or Android gesture) returns to
  // the role choice. Once linked, the phone stays in child mode: only the
  // parent can unlink it.
  const canGoBack = link.status === 'unlinked' && !linking;
  useFocusEffect(
    useCallback(() => {
      if (!canGoBack) {
        return undefined;
      }
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          handleResetRole();
          return true;
        },
      );
      return () => subscription.remove();
    }, [canGoBack, handleResetRole]),
  );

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
      title="Change role (development build)"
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
          <Text style={styles.loadingText}>Getting ready…</Text>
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
      <HeroScreen
        testID="child-linked"
        circles={TEXT_CIRCLES}
        header={
          <>
            <View style={styles.person}>
              <ChildAvatar childId={link.link.childId} size={72} ring />
              <View style={styles.personText}>
                <Text style={styles.name}>{`Hi, ${link.link.childName}`}</Text>
                <StatusPill tone="success" label="Linked to your parent" />
              </View>
            </View>
            <Text style={styles.subtitle}>
              SensoryGuard helps keep YouTube Shorts safe on this phone.
            </Text>
          </>
        }
      >
        <PastelCard tone="lavender" style={styles.linkedCard}>
          <IconBadge icon="info" />
          <Text style={styles.linkedText}>
            Your parent can see your Shorts and screen time each day, and can
            set daily limits.
          </Text>
        </PastelCard>

        <ProtectionSetup
          onStartStep={step => navigation.navigate('Consent', { step })}
        />

        {devButton}
      </HeroScreen>
    );
  }

  // ------------------------------------------------------------ unlinked
  return (
    <HeroScreen
      testID="child-link"
      circles={TEXT_CIRCLES}
      keyboardAware
      header={
        <>
          <ScreenHeader
            onDark
            onBack={canGoBack ? handleResetRole : undefined}
          />
          <View style={styles.logo}>
            <Logo size={40} />
          </View>
          <Text style={styles.title}>Link to your parent</Text>
          <Text style={styles.subtitle}>
            On your parent's phone, open SensoryGuard and tap "Add child". Then
            scan the QR code they show you.
          </Text>
        </>
      }
    >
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

      {devButton}
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
  },
  loadingText: {
    ...typography.body,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  personText: {
    flex: 1,
    marginLeft: spacing.md,
    gap: spacing.xs,
  },
  name: {
    ...typography.title,
    color: colors.textOnPrimary,
  },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.title,
    color: colors.textOnPrimary,
    marginTop: spacing.md,
  },
  subtitle: {
    ...typography.body,
    color: colors.textOnPrimarySoft,
    marginTop: spacing.sm,
  },
  linkedCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  linkedText: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
    flex: 1,
    marginLeft: 14,
  },
  devButton: {
    marginTop: spacing.lg,
  },
});
