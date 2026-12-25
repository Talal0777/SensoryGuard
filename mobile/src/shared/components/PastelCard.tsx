import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { pastels, radius, spacing, type PastelName } from '../../theme';

type Props = {
  tone: PastelName;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Makes the whole card a button. */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/** Rounded card with a soft gradient. A button when `onPress` is given. */
export function PastelCard({
  tone,
  children,
  style,
  testID,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: Props) {
  const { from, to } = pastels[tone];
  const gradientId = `pastel-${tone}`;
  const gradient = (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
      </Svg>
    </View>
  );

  if (!onPress) {
    return (
      <View
        testID={testID}
        style={[styles.card, { backgroundColor: from }, style]}
      >
        {gradient}
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: from },
        style,
        pressed && styles.pressed,
      ]}
    >
      {gradient}
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.8,
  },
});
