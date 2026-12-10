import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
import {
  useBarcodeScannerOutput,
  type Barcode,
  type TargetBarcodeFormat,
} from 'react-native-vision-camera-barcode-scanner';
import { colors, spacing, typography } from '../../theme';

/** How long to wait for the camera list before saying there is no camera. */
const CAMERA_LOOKUP_TIMEOUT_MS = 4000;

/** Module-level so the scanner output is not recreated on every render. */
const QR_FORMATS: TargetBarcodeFormat[] = ['qr-code'];

type Props = {
  isActive: boolean;
  onBarcodeScanned: (barcodes: Barcode[]) => void;
  onError: (error: Error) => void;
  style?: ViewStyle;
};

/**
 * Rear camera that reports QR codes.
 *
 * VisionCamera loads its camera list asynchronously, and its ready-made
 * CodeScanner throws if no camera is available yet. This component waits
 * instead: it shows "Starting camera…" and only reports "no camera" if
 * none appears after a few seconds (e.g. on an emulator without a camera).
 */
export function QrScanner({
  isActive,
  onBarcodeScanned,
  onError,
  style,
}: Props) {
  const device = useCameraDevice('back');
  const output = useBarcodeScannerOutput({
    barcodeFormats: QR_FORMATS,
    onBarcodeScanned,
    onError,
  });
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (device) {
      return;
    }
    const timer = setTimeout(() => setGaveUp(true), CAMERA_LOOKUP_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [device]);

  if (!device) {
    return (
      <View style={[styles.placeholder, style]} testID="camera-placeholder">
        {gaveUp ? (
          <Text style={styles.text} testID="no-camera">
            No camera was found on this phone. Go back and type the code
            instead.
          </Text>
        ) : (
          <>
            <ActivityIndicator color={colors.white} />
            <Text style={styles.text}>Starting camera…</Text>
          </>
        )}
      </View>
    );
  }

  return (
    <Camera
      style={style}
      device={device}
      isActive={isActive}
      outputs={[output]}
      onError={onError}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
    padding: spacing.lg,
  },
  text: {
    ...typography.body,
    color: colors.white,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
