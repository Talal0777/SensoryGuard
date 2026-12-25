import type { ViewStyle } from 'react-native';

/** Soft shadows for cards that float above the page. */
export const shadows = {
  card: { boxShadow: '0px 8px 24px rgba(28, 40, 92, 0.10)' },
  floating: { boxShadow: '0px 8px 30px rgba(28, 40, 92, 0.16)' },
} satisfies Record<string, ViewStyle>;
