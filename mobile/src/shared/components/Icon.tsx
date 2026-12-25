import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../../theme';

/** Line icons drawn for SensoryGuard, on a 24 x 24 grid. */
const PATHS = {
  home: [
    'M4 11.5 L12 4 L20 11.5 V18 A2.5 2.5 0 0 1 17.5 20.5 H6.5 A2.5 2.5 0 0 1 4 18 Z',
    'M9.5 16 H14.5',
  ],
  chart: ['M5 20 V13', 'M12 20 V4', 'M19 20 V10'],
  bell: [
    'M6 10 A6 6 0 0 1 18 10 C18 15 20 16 20 17 H4 C4 16 6 15 6 10 Z',
    'M10 20.5 H14',
  ],
  user: [
    'M12 4 A4 4 0 1 1 12 12 A4 4 0 1 1 12 4 Z',
    'M4.5 20.5 C5.3 16.5 8.5 15 12 15 C15.5 15 18.7 16.5 19.5 20.5',
  ],
  shield: [
    'M12 3 L5 5.5 V11 C5 16 8 19 12 21 C16 19 19 16 19 11 V5.5 Z',
    'M9 11.5 L11.2 13.7 L15.2 9.7',
  ],
  clock: [
    'M12 3.5 A8.5 8.5 0 1 1 12 20.5 A8.5 8.5 0 1 1 12 3.5 Z',
    'M12 7.5 V12 L15 14',
  ],
  shorts: [
    'M9.5 3 H14.5 A3.5 3.5 0 0 1 18 6.5 V17.5 A3.5 3.5 0 0 1 14.5 21 H9.5 A3.5 3.5 0 0 1 6 17.5 V6.5 A3.5 3.5 0 0 1 9.5 3 Z',
    'M10.5 9.3 L14.5 12 L10.5 14.7 Z',
  ],
  hidden: [
    'M4 4 L20 20',
    'M9 5.5 A10 10 0 0 1 12 5 C17 5 20 9.5 21 12 A14 14 0 0 1 18.5 15.7',
    'M6 7.5 A13 13 0 0 0 3 12 C4 14.5 7 19 12 19 A9.5 9.5 0 0 0 16 18.1',
  ],
  star: [
    'M12 4 L13.9 9.1 L19 11 L13.9 12.9 L12 18 L10.1 12.9 L5 11 L10.1 9.1 Z',
    'M19 17 V20',
    'M17.5 18.5 H20.5',
  ],
  phone: [
    'M9 3 H15 A2.5 2.5 0 0 1 17.5 5.5 V18.5 A2.5 2.5 0 0 1 15 21 H9 A2.5 2.5 0 0 1 6.5 18.5 V5.5 A2.5 2.5 0 0 1 9 3 Z',
    'M11 17.5 H13',
  ],
  down: ['M6 9.5 L12 15.5 L18 9.5'],
  right: ['M9.5 6 L15.5 12 L9.5 18'],
  left: ['M14.5 6 L8.5 12 L14.5 18'],
  check: ['M5 12.5 L9.5 17 L19 7.5'],
  plus: ['M12 5 V19', 'M5 12 H19'],
  warning: ['M12 4 L3 19.5 H21 Z', 'M12 10 V14', 'M12 16.8 V16.9'],
  camera: [
    'M7 7 L8.5 4.5 H15.5 L17 7 H18.5 A2.5 2.5 0 0 1 21 9.5 V17 A2.5 2.5 0 0 1 18.5 19.5 H5.5 A2.5 2.5 0 0 1 3 17 V9.5 A2.5 2.5 0 0 1 5.5 7 Z',
    'M12 9.8 A3.4 3.4 0 1 1 12 16.6 A3.4 3.4 0 1 1 12 9.8 Z',
  ],
  lock: [
    'M8 10.5 H16 A3 3 0 0 1 19 13.5 V17.5 A3 3 0 0 1 16 20.5 H8 A3 3 0 0 1 5 17.5 V13.5 A3 3 0 0 1 8 10.5 Z',
    'M8 10.5 V8 A4 4 0 0 1 16 8 V10.5',
  ],
  info: [
    'M12 3.5 A8.5 8.5 0 1 1 12 20.5 A8.5 8.5 0 1 1 12 3.5 Z',
    'M12 11 V16',
    'M12 8 V8.1',
  ],
  logout: [
    'M10 4 H7 A3 3 0 0 0 4 7 V17 A3 3 0 0 0 7 20 H10',
    'M15 8 L19 12 L15 16',
    'M19 12 H10',
  ],
  trash: ['M5 7 H19', 'M10 4 H14', 'M7 7 L8 20 H16 L17 7'],
  edit: ['M5 19 L6 15 L16 5 L19 8 L9 18 Z', 'M14 7 L17 10'],
  unlink: [
    'M10 8 L12 6 A4 4 0 0 1 18 12 L16 14',
    'M14 16 L12 18 A4 4 0 0 1 6 12 L8 10',
    'M4 4 L20 20',
  ],
} as const;

export type IconName = keyof typeof PATHS;

type Props = {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

/** A decorative line icon. The text or button next to it has the meaning. */
export function Icon({
  name,
  size = 22,
  color = colors.primary,
  strokeWidth = 2,
}: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {PATHS[name].map(d => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </Svg>
  );
}
