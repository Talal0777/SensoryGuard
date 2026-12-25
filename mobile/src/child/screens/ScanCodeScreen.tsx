import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { useCameraPermission } from 'react-native-vision-camera';
import type { Barcode } from 'react-native-vision-camera-barcode-scanner';
import {
  IconBadge,
  PrimaryButton,
  ScreenContainer,
  ScreenHeader,
  SecondaryButton,
} from '../../shared/components';
import { FocusStatusBar } from '../../shared/components/FocusStatusBar';
import { parsePairingQrValue } from '../../pairing/pairingCode';
import type { RootScreenProps } from '../../navigation/types';
import { QrScanner } from '../components/QrScanner';
import { colors, radius, spacing, typography } from '../../theme';

const WRONG_CODE_MESSAGE_MS = 2500;

function useAppIsActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return active;
}

export function ScanCodeScreen({ navigation }: RootScreenProps<'ScanCode'>) {
  const { hasPermission, canRequestPermission, requestPermission } =
    useCameraPermission();
  const isFocused = useIsFocused();
  const appActive = useAppIsActive();
  const [hint, setHint] = useState<string | null>(null);
  const handled = useRef(false);

  // Ask for the camera as soon as the screen opens, if Android allows asking.
  useEffect(() => {
    if (!hasPermission && canRequestPermission) {
      requestPermission();
    }
  }, [hasPermission, canRequestPermission, requestPermission]);

  useEffect(() => {
    if (!hint) {
      return;
    }
    const timer = setTimeout(() => setHint(null), WRONG_CODE_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [hint]);

  const onBarcodeScanned = useCallback(
    (barcodes: Barcode[]) => {
      if (handled.current) {
        return;
      }
      for (const barcode of barcodes) {
        const code = barcode.rawValue
          ? parsePairingQrValue(barcode.rawValue)
          : null;
        if (code) {
          handled.current = true;
          navigation.popTo('ChildHome', { scannedCode: code });
          return;
        }
      }
      if (barcodes.length > 0) {
        setHint(
          "That isn't a SensoryGuard code. Scan the code on your parent's phone.",
        );
      }
    },
    [navigation],
  );

  const onCameraError = useCallback(
    () => setHint("The camera couldn't start. Type the code instead."),
    [],
  );

  const goBack = () => navigation.goBack();

  if (!hasPermission) {
    return (
      <ScreenContainer>
        <ScreenHeader onBack={goBack} />
        <View style={styles.permission} testID="camera-permission">
          <IconBadge icon="camera" size={64} background={colors.primaryLight} />
          <Text style={styles.title}>Allow the camera</Text>
          <Text style={styles.body}>
            SensoryGuard uses the camera only to scan the QR code on your
            parent's phone. Nothing is recorded.
          </Text>
        </View>
        <View style={styles.spacer} />
        {canRequestPermission ? (
          <PrimaryButton title="Allow camera" onPress={requestPermission} />
        ) : (
          <PrimaryButton
            title="Open settings"
            onPress={() => Linking.openSettings()}
          />
        )}
        <SecondaryButton
          title="Type the code instead"
          onPress={goBack}
          style={styles.secondary}
        />
      </ScreenContainer>
    );
  }

  return (
    <View style={styles.cameraScreen} testID="scan-screen">
      <FocusStatusBar light />
      <QrScanner
        style={StyleSheet.absoluteFill}
        isActive={isFocused && appActive}
        onBarcodeScanned={onBarcodeScanned}
        onError={onCameraError}
      />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <SecondaryButton
            title="Cancel"
            onPress={goBack}
            style={styles.cancel}
          />
        </View>
        <View style={styles.frameArea}>
          <View style={styles.frame} />
          <Text style={styles.overlayText}>
            Point the camera at the QR code on your parent's phone
          </Text>
          {hint ? (
            <Text style={styles.hint} testID="scan-hint">
              {hint}
            </Text>
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const FRAME_SIZE = 240;

const styles = StyleSheet.create({
  permission: {
    marginTop: spacing.lg,
  },
  title: {
    ...typography.title,
    marginTop: spacing.md,
  },
  body: {
    ...typography.body,
    marginTop: spacing.sm,
  },
  spacer: {
    flex: 1,
  },
  secondary: {
    marginTop: spacing.md,
  },
  cameraScreen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  topBar: {
    alignItems: 'flex-start',
  },
  cancel: {
    height: 44,
    paddingHorizontal: spacing.md,
  },
  frameArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    borderRadius: radius.xl,
    borderWidth: 3,
    borderColor: colors.white,
  },
  overlayText: {
    ...typography.label,
    color: colors.white,
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  hint: {
    ...typography.body,
    fontSize: 14,
    color: colors.white,
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    overflow: 'hidden',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
    textAlign: 'center',
  },
});
