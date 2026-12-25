import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../../theme';
import { FocusStatusBar } from './FocusStatusBar';

/** Space kept between the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 96;

/** A decorative circle: centre (from the left or right edge) and radius. */
type Circle = { left?: number; right?: number; top: number; size: number };

const CIRCLES: Circle[] = [
  { right: -60, top: -92, size: 224 },
  { left: -52, top: 130, size: 92 },
  { right: 20, top: 170, size: 30 },
];

/** Smaller circles that leave room for text on the left. */
export const TEXT_CIRCLES: Circle[] = [
  { right: -70, top: -80, size: 180 },
  { right: 130, top: 40, size: 26 },
];

type Props = {
  /** Content of the coloured header. */
  header: React.ReactNode;
  /** Content of the white sheet underneath. */
  children: React.ReactNode;
  tone?: 'navy' | 'peach';
  /** Pink circles behind the header; pass [] for none. */
  circles?: Circle[];
  headerStyle?: StyleProp<ViewStyle>;
  sheetStyle?: StyleProp<ViewStyle>;
  /** Extra room at the end, e.g. for the floating tab bar. */
  bottomSpace?: number;
  /** For screens with text fields: keeps the focused one visible. */
  keyboardAware?: boolean;
  testID?: string;
};

/** Scrolling screen with a coloured header and a rounded white sheet. */
export function HeroScreen({
  header,
  children,
  tone = 'navy',
  circles = CIRCLES,
  headerStyle,
  sheetStyle,
  bottomSpace,
  keyboardAware = false,
  testID,
}: Props) {
  const insets = useSafeAreaInsets();
  const navy = tone === 'navy';

  // True once the header content moves under the clock and battery.
  const [scrolled, setScrolled] = useState(false);
  const strip = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(strip, {
      toValue: scrolled ? 1 : 0,
      duration: 120,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [strip, scrolled]);

  // Tapping the tab you are already on scrolls back to the top.
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTop(scrollRef);

  const scrollProps = {
    testID,
    style: styles.scroll,
    showsVerticalScrollIndicator: false,
    scrollEventThrottle: 16,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
      setScrolled(event.nativeEvent.contentOffset.y > spacing.md),
  };
  const background = {
    backgroundColor: navy ? colors.primary : colors.peach,
  };

  const contentStyle = [
    styles.content,
    { paddingBottom: bottomSpace ?? insets.bottom + spacing.lg },
  ];
  const content = (
    <>
      <View
        style={[
          styles.header,
          background,
          { paddingTop: insets.top + spacing.md },
          headerStyle,
        ]}
      >
        <View style={styles.circles} pointerEvents="none">
          {circles.map(({ size, ...position }, index) => (
            <View
              key={index}
              style={[
                styles.circle,
                position,
                {
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: navy ? colors.accent : colors.dangerBorder,
                },
              ]}
            />
          ))}
        </View>
        {header}
      </View>
      <View style={[styles.sheet, sheetStyle]}>{children}</View>
    </>
  );

  return (
    <View style={styles.screen}>
      <FocusStatusBar light={navy} />
      {keyboardAware ? (
        <KeyboardAwareScrollView
          {...scrollProps}
          contentContainerStyle={contentStyle}
          bottomOffset={KEYBOARD_GAP}
          keyboardShouldPersistTaps="handled"
        >
          {content}
        </KeyboardAwareScrollView>
      ) : (
        <ScrollView
          {...scrollProps}
          ref={scrollRef}
          contentContainerStyle={contentStyle}
        >
          {content}
        </ScrollView>
      )}
      {/* Keeps the clock and battery readable once the header scrolls away. */}
      <Animated.View
        style={[
          styles.statusBar,
          background,
          { height: insets.top, opacity: strip },
        ]}
        pointerEvents="none"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  header: {
    paddingHorizontal: spacing.screen,
    // The sheet covers the last part, so its round corners show the header.
    paddingBottom: radius.sheet + spacing.lg,
  },
  circles: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  circle: {
    position: 'absolute',
  },
  sheet: {
    flexGrow: 1,
    marginTop: -radius.sheet,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.background,
  },
  statusBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
