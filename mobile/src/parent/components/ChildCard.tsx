import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusPill } from '../../shared/components/StatusPill';
import { formatLastSeen, getPresence } from '../../pairing/presence';
import type { ChildRecord } from '../../pairing/types';
import { colors, radius, spacing, typography } from '../../theme';

type Props = {
  child: ChildRecord;
  /** Current time, refreshed by the parent screen so "last seen" stays fresh. */
  nowMs: number;
  /** Called for children that are still waiting to be linked. */
  onShowCode: (child: ChildRecord) => void;
  /** Opens the unlink / remove options for this child. */
  onManage: (child: ChildRecord) => void;
};

/** One row in the parent's list of children. */
export function ChildCard({ child, nowMs, onShowCode, onManage }: Props) {
  const presence = getPresence(child, nowMs);
  const waiting = presence.kind === 'waiting';
  const initial = child.name.trim().charAt(0).toUpperCase() || '?';

  let pill: React.ReactNode;
  let detail: string | null = child.deviceModel;
  switch (presence.kind) {
    case 'waiting':
      pill = <StatusPill tone="warning" label="Waiting to link" />;
      detail = null;
      break;
    case 'online':
      pill = <StatusPill tone="success" label="Online" />;
      break;
    case 'offline':
      pill = <StatusPill tone="neutral" label="Offline" />;
      detail = [formatLastSeen(presence.lastSeenMs, nowMs), child.deviceModel]
        .filter(Boolean)
        .join(' · ');
      break;
    default:
      pill = <StatusPill tone="success" label="Connected" />;
  }

  return (
    <View style={styles.card} testID={`child-card-${child.id}`}>
      <Pressable
        testID={`child-open-${child.id}`}
        onPress={waiting ? () => onShowCode(child) : undefined}
        disabled={!waiting}
        accessibilityRole={waiting ? 'button' : undefined}
        accessibilityLabel={`${child.name}, ${
          waiting ? 'waiting to link' : presence.kind
        }`}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={1}>
            {child.name}
          </Text>
          {pill}
          {waiting ? (
            <Text style={styles.link}>Show link code</Text>
          ) : detail ? (
            <Text
              style={styles.meta}
              numberOfLines={1}
              testID={`child-detail-${child.id}`}
            >
              {detail}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        testID={`child-manage-${child.id}`}
        onPress={() => onManage(child)}
        accessibilityRole="button"
        accessibilityLabel={`Manage ${child.name}`}
        hitSlop={8}
        style={({ pressed }) => [styles.manage, pressed && styles.pressed]}
      >
        <Text style={styles.manageText}>Manage</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    marginBottom: spacing.sm + 4,
    overflow: 'hidden',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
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
  manage: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  manageText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
});
