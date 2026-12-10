import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../../theme';

type Props = {
  size?: number;
};

/** SensoryGuard mark: a blue shield with a white check. */
export function Logo({ size = 96 }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      accessibilityLabel="SensoryGuard logo"
    >
      <Path
        d="M32 4 L54 12 V30 C54 45 44 56 32 60 C20 56 10 45 10 30 V12 Z"
        fill={colors.primary}
      />
      <Path
        d="M22 32 L29 39 L43 25"
        stroke={colors.white}
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
