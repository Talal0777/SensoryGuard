import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../shared/components';
import { colors, radius, spacing, typography } from '../../theme';
import { useScreenshotsBlocked } from '../useScreenshotsBlocked';

export const PIN_LENGTH = 6;

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

type Props = {
  title: string;
  /** One short sentence under the title. */
  note?: string;
  /** Shown instead of the note, in red. */
  error?: string | null;
  value: string;
  /** Gets a change, so that fast taps are never lost. */
  onChange: (change: (value: string) => string) => void;
  disabled?: boolean;
};

/**
 * Six dots and a number pad. It is drawn by the app itself: a keyboard could
 * remember what is typed.
 */
export function PinPad({
  title,
  note,
  error,
  value,
  onChange,
  disabled = false,
}: Props) {
  useScreenshotsBlocked();

  const key = (digit: string) => (
    <Pressable
      key={digit}
      testID={`pin-${digit}`}
      onPress={() =>
        onChange(pin => (pin.length < PIN_LENGTH ? pin + digit : pin))
      }
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={digit}
      style={({ pressed }) => [styles.key, pressed && styles.pressed]}
    >
      <Text style={styles.digit} maxFontSizeMultiplier={1.3}>
        {digit}
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.pad}>
      <Text style={styles.title}>{title}</Text>
      {error ? (
        <Text
          style={styles.error}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          testID="pin-error"
        >
          {error}
        </Text>
      ) : note ? (
        <Text style={styles.note}>{note}</Text>
      ) : null}
      <View
        style={styles.dots}
        accessible
        accessibilityLabel={`${value.length} of ${PIN_LENGTH} numbers entered`}
        accessibilityLiveRegion="polite"
        testID="pin-dots"
      >
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <View
            key={index}
            style={[styles.dot, index < value.length && styles.dotFilled]}
          />
        ))}
      </View>
      {ROWS.map(row => (
        <View key={row[0]} style={styles.row}>
          {row.map(key)}
        </View>
      ))}
      <View style={styles.row}>
        <View style={styles.space} />
        {key('0')}
        <Pressable
          testID="pin-delete"
          onPress={() => onChange(pin => pin.slice(0, -1))}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Delete"
          style={({ pressed }) => [styles.space, pressed && styles.pressed]}
        >
          <Icon name="left" color={colors.textPrimary} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

const KEY_HEIGHT = 60;

const styles = StyleSheet.create({
  pad: {
    marginBottom: spacing.md,
  },
  title: {
    ...typography.heading,
    textAlign: 'center',
  },
  note: {
    ...typography.body,
    fontSize: 15,
    textAlign: 'center',
  },
  error: {
    ...typography.label,
    fontSize: 15,
    textAlign: 'center',
    color: colors.danger,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginVertical: spacing.md,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  dotFilled: {
    backgroundColor: colors.primary,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  key: {
    flex: 1,
    minHeight: KEY_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  space: {
    flex: 1,
    minHeight: KEY_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
  },
  pressed: {
    backgroundColor: colors.primaryBorder,
  },
  digit: {
    ...typography.title,
    fontSize: 24,
    lineHeight: 32,
  },
});
