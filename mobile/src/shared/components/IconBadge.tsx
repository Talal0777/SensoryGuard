import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../theme';
import { Icon, type IconName } from './Icon';

type Props = {
  icon: IconName;
  color?: string;
  background?: string;
  size?: number;
};

/** An icon in a round white (or coloured) circle. */
export function IconBadge({
  icon,
  color = colors.primary,
  background = colors.white,
  size = 44,
}: Props) {
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: background,
        },
      ]}
    >
      <Icon name={icon} color={color} size={Math.round(size / 2)} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
