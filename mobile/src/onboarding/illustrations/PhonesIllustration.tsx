import React from 'react';
import { StyleSheet, View } from 'react-native';
import { IconBadge } from '../../shared/components';
import { colors } from '../../theme';

const SIZE = 70;

/** Two phones that are linked. */
export function PhonesIllustration() {
  return (
    <View style={styles.row}>
      <IconBadge icon="phone" size={SIZE} />
      <View style={styles.right}>
        <IconBadge
          icon="phone"
          size={SIZE}
          color={colors.danger}
          background={colors.peach}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  right: {
    marginLeft: -16,
  },
});
