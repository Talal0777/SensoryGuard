import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { illustrationColors as c } from './palette';

type Props = {
  size?: number;
};

/** Two children side by side. */
export function ChildIllustration({ size = 110 }: Props) {
  return (
    <Svg
      width={size}
      height={(size * 100) / 120}
      viewBox="0 0 120 100"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Boy */}
      <Rect x={22} y={68} width={36} height={32} rx={15} fill={c.shirtBlue} />
      <Circle cx={40} cy={48} r={14} fill={c.skin} />
      <Path
        d="M26 46 C26 35 33 32 40 32 C48 32 54 36 54 46 C50 40 45 39 40 39 C34 39 29 41 26 46 Z"
        fill={c.hairGinger}
      />
      <Circle cx={35} cy={49} r={1.6} fill={c.eye} />
      <Circle cx={45} cy={49} r={1.6} fill={c.eye} />
      <Path
        d="M36 54 Q40 57 44 54"
        stroke={c.eye}
        strokeWidth={1.4}
        strokeLinecap="round"
        fill="none"
      />

      {/* Girl: pigtails behind the head */}
      <Circle cx={65} cy={46} r={7} fill={c.hairDark} />
      <Circle cx={95} cy={46} r={7} fill={c.hairDark} />
      <Rect x={62} y={68} width={36} height={32} rx={15} fill={c.shirtPink} />
      <Circle cx={80} cy={48} r={14} fill={c.skin} />
      <Path
        d="M66 46 C66 35 73 32 80 32 C88 32 94 36 94 46 C90 40 85 38 80 39 C74 38 69 41 66 46 Z"
        fill={c.hairDark}
      />
      <Circle cx={75} cy={49} r={1.6} fill={c.eye} />
      <Circle cx={85} cy={49} r={1.6} fill={c.eye} />
      <Path
        d="M76 54 Q80 57 84 54"
        stroke={c.eye}
        strokeWidth={1.4}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}
