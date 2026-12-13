import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { illustrationColors as c } from './palette';

type Props = {
  size?: number;
};

/** Two adults side by side. */
export function ParentsIllustration({ size = 110 }: Props) {
  return (
    <Svg
      width={size}
      height={(size * 100) / 120}
      viewBox="0 0 120 100"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Mum: long hair sits behind everything */}
      <Rect x={62} y={26} width={40} height={44} rx={18} fill={c.hairDark} />

      {/* Dad */}
      <Rect x={16} y={62} width={44} height={38} rx={18} fill={c.shirtSky} />
      <Circle cx={38} cy={42} r={17} fill={c.skin} />
      <Path
        d="M21 40 C21 26 30 22 38 22 C47 22 55 27 55 40 C51 33 45 31 38 31 C31 31 25 34 21 40 Z"
        fill={c.hairGinger}
      />
      <Circle cx={32} cy={42} r={1.8} fill={c.eye} />
      <Circle cx={44} cy={42} r={1.8} fill={c.eye} />
      <Path
        d="M31 50 C34 47 42 47 45 50 C42 52 34 52 31 50 Z"
        fill={c.hairGinger}
      />

      {/* Mum */}
      <Rect x={60} y={62} width={44} height={38} rx={18} fill={c.shirtRed} />
      <Circle cx={82} cy={42} r={16} fill={c.skin} />
      <Path
        d="M66 40 C66 28 74 24 82 24 C91 24 98 29 98 40 C93 34 88 32 82 33 C76 32 70 35 66 40 Z"
        fill={c.hairDark}
      />
      <Circle cx={76} cy={43} r={1.8} fill={c.eye} />
      <Circle cx={88} cy={43} r={1.8} fill={c.eye} />
      <Path
        d="M78 49 Q82 52 86 49"
        stroke={c.eye}
        strokeWidth={1.5}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}
