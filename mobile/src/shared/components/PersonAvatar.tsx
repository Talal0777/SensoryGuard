import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Fixed colours for the drawn people (not part of the UI theme). */
const SKIN = '#FBCFA8';
const NECK = '#EDB48B';
const LINE = '#141B34';
const BROWN = '#5A3A2C';
const DARK = '#3B2A3F';

type Look = {
  hair: string;
  shirt: string;
  /** Hair behind the head. */
  back?: React.ReactNode;
  /** Hair over the forehead. */
  front: string;
};

const LOOKS = {
  boy: {
    hair: BROWN,
    shirt: '#FFFFFF',
    front:
      'M17.5 31 C16 19 25 14 33 14.5 C42 15 47.5 21 46.5 31 C43 26 38 24.5 33 25.5 C27 26.5 21 26 17.5 31 Z',
  },
  girl: {
    hair: DARK,
    shirt: '#243F9C',
    back: (
      <>
        <Circle cx={13} cy={31} r={7} fill={DARK} />
        <Circle cx={51} cy={31} r={7} fill={DARK} />
      </>
    ),
    front:
      'M17.5 32 C16 19 24 14 32 14 C40 14 48 19 46.5 32 C43 26 38 23.5 32 20 C27 24 21 26 17.5 32 Z',
  },
  dad: {
    hair: BROWN,
    shirt: '#243F9C',
    front:
      'M18 30 C16.5 18 25 14 32 14 C39 14 47.5 18 46 30 C42 24 38 23 32 23 C26 23 22 24 18 30 Z',
  },
  mum: {
    hair: DARK,
    shirt: '#F59CA9',
    back: <Rect x={14} y={14} width={36} height={38} rx={17} fill={DARK} />,
    front:
      'M17.5 32 C17 20 24 14.5 32 14.5 C40 14.5 47 19.5 46.5 32 C41 28 37 25 34 20 C30 26 24 28 17.5 32 Z',
  },
  /** For any child: the app does not know if it is a boy or a girl. */
  child: {
    hair: BROWN,
    shirt: '#FFFFFF',
    back: <Rect x={15.5} y={14} width={33} height={24} rx={12} fill={BROWN} />,
    front:
      'M17.5 31 C17 19 24 14 32 14 C40 14 47 19 46.5 31 C44 27.5 41 25 38.5 23 C31 26.5 23 26.5 17.5 31 Z',
  },
} satisfies Record<string, Look>;

export type PersonLook = keyof typeof LOOKS;

type Props = {
  look: PersonLook;
  background: string;
  size?: number;
  /** Replaces the shirt colour. */
  shirt?: string;
  /** White ring around the picture, for coloured headers. */
  ring?: boolean;
};

/** A simple drawn person in a circle. Decorative: the name is next to it. */
export function PersonAvatar({
  look,
  background,
  size = 48,
  shirt,
  ring = false,
}: Props) {
  const person: Look = LOOKS[look];
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: background,
        },
        ring && styles.ring,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 64 64">
        {person.back}
        <Rect
          x={13}
          y={48}
          width={38}
          height={28}
          rx={13}
          fill={shirt ?? person.shirt}
        />
        <Rect x={28} y={40} width={8} height={12} rx={4} fill={NECK} />
        <Circle cx={32} cy={32} r={14} fill={SKIN} />
        <Path d={person.front} fill={person.hair} />
        <Circle cx={27} cy={33} r={1.7} fill={LINE} />
        <Circle cx={37} cy={33} r={1.7} fill={LINE} />
        <Path
          d="M28 38.5 Q32 42 36 38.5"
          stroke={LINE}
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    overflow: 'hidden',
  },
  ring: {
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },
});
