import React from 'react';
import { StyleSheet, View } from 'react-native';
import { PersonAvatar } from '../../shared/components';
import type { PersonLook } from '../../shared/components/PersonAvatar';

type Person = { look: PersonLook; background: string };

const SIZE = 70;

/** Two drawn people in circles that overlap a little. */
export function PersonPair({ left, right }: { left: Person; right: Person }) {
  return (
    <View style={styles.row}>
      <PersonAvatar {...left} size={SIZE} />
      <View style={styles.right}>
        <PersonAvatar {...right} size={SIZE} />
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
