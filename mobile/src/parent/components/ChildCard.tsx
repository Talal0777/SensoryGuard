import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusPill } from '../../shared/components/StatusPill';
import type { ChildRecord } from '../../pairing/types';
import { colors, radius, spacing, typography } from '../../theme';

type Props = {
  child: ChildRecord;
  /** Called for children that are still waiting to be linked. */
  onShowCode: (child: ChildRecord) => void;
};

/** One row in the parent's list of children. */
export function ChildCard({ child, onShowCode }: Props) {
  const connected = child.status === 'connected';
  const initial = child.name.trim().charAt(0).toUpperCase() || '?';

  return (
    <Pressable
      testID={`child-card-${child.id}`}
      onPress={connected ? undefined : () => onShowCode(child)}
      disabled={connected}
      accessibilityRole={connected ? undefined : 'button'}
      accessibilityLabel={`${child.name}, ${
        connected ? 'connected' : 'waiting to link'
      }`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initial}</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {child.name}
        </Text>
        {connected ? (
          <>
            <StatusPill tone="success" label="Connected" />
            {child.deviceModel ? (
              <Text style={styles.meta} numberOfLines={1}>
                {child.deviceModel}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <StatusPill tone="warning" label="Waiting to link" />
            <Text style={styles.link}>Show link code</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    marginBottom: spacing.sm + 4,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.primary,
  },
  body: {
    flex: 1,
  },
  name: {
    ...typography.label,
    fontSize: 17,
    marginBottom: spacing.xs,
  },
  meta: {
    ...typography.caption,
    marginTop: spacing.xs,
  },
  link: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
    marginTop: spacing.xs,
  },
});
