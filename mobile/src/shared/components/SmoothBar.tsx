import React, { useEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

type Props = {
  /** How full the bar is, from 0 to 100. */
  percent: number;
  /** "x" fills from the left, "y" from the bottom. */
  axis?: 'x' | 'y';
  /** Length of a full bar. Defaults to the whole parent. */
  length?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** A bar that grows or shrinks smoothly when its value changes. */
export function SmoothBar({
  percent,
  axis = 'x',
  length,
  style,
  children,
}: Props) {
  const shown = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(shown, {
      toValue: percent,
      duration: 350,
      easing: Easing.out(Easing.cubic),
      // Width and height cannot run on the native driver.
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [shown, percent]);

  const inputRange = [0, 100];
  const size =
    length === undefined
      ? shown.interpolate({ inputRange, outputRange: ['0%', '100%'] })
      : shown.interpolate({ inputRange, outputRange: [0, length] });

  return (
    <Animated.View
      style={[style, axis === 'x' ? { width: size } : { height: size }]}
    >
      {children}
    </Animated.View>
  );
}
