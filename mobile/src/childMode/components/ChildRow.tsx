import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChildAvatar, Icon } from '../../shared/components';
import { colors, spacing, typography } from '../../theme';

type Props = {
  childId: string;
  name: string;
  /** What is left today. */
  text: string;
  selected: boolean;
  onPress: () => void;
};

/** One child to choose from. */
export function ChildRow({ childId, name, text, selected, onPress }: Props) {
  return (
    <Pressable
      testID={`pick-${childId}`}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${name}, ${text}`}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      <ChildAvatar childId={childId} size={48} />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.text}>{text}</Text>
      </View>
      {selected ? (
        <View style={styles.check}>
          <Icon name="check" size={17} color={colors.white} strokeWidth={3} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    marginBottom: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  pressed: {
    opacity: 0.8,
  },
  body: {
    flex: 1,
    marginLeft: 14,
    marginRight: spacing.sm,
  },
  name: {
    ...typography.label,
    fontSize: 17,
  },
  text: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
});
