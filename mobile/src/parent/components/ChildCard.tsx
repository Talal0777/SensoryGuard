import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusPill } from '../../shared/components/StatusPill';
import { formatLastSeen, getPresence } from '../../pairing/presence';
import type { ChildRecord, DayCounts } from '../../pairing/types';
import { useTodayCounts } from '../../reports/useTodayCounts';
import { formatDuration } from '../../reports/formatDuration';
import { getChildAlerts } from '../childAlerts';
import { colors, radius, spacing, typography } from '../../theme';

type Props = {
  child: ChildRecord;
  /** The signed-in parent, to read the child's daily reports. */
  parentUid: string | undefined;
  /** Current time, refreshed by the parent screen so "last seen" stays fresh. */
  nowMs: number;
  /** Opens the child's details. */
  onOpen: (child: ChildRecord) => void;
};

/** "Today: 14 Shorts · 2 hidden" or "Today: no Shorts yet". */
export function formatTodayCounts(
  counts: Pick<DayCounts, 'seen' | 'hidden'>,
): string {
  if (counts.seen === 0 && counts.hidden === 0) {
    return 'Today: no Shorts yet';
  }
  const shorts = `${counts.seen} ${counts.seen === 1 ? 'Short' : 'Shorts'}`;
  return `Today: ${shorts} · ${counts.hidden} hidden`;
}

/** The pill and the grey line under the name, for a child's phone status. */
export function describePresence(child: ChildRecord, nowMs: number) {
  const presence = getPresence(child, nowMs);
  switch (presence.kind) {
    case 'waiting':
      return {
        pill: <StatusPill tone="warning" label="Waiting to link" />,
        detail: null,
        label: 'waiting to link',
      };
    case 'online':
      return {
        pill: <StatusPill tone="success" label="Online" />,
        detail: child.deviceModel,
        label: 'online',
      };
    case 'offline':
      return {
        pill: <StatusPill tone="neutral" label="Offline" />,
        detail: [formatLastSeen(presence.lastSeenMs, nowMs), child.deviceModel]
          .filter(Boolean)
          .join(' · '),
        label: 'offline',
      };
    default:
      return {
        pill: <StatusPill tone="success" label="Connected" />,
        detail: child.deviceModel,
        label: 'connected',
      };
  }
}

/** One row in the parent's list of children. Tapping it opens the details. */
export function ChildCard({ child, parentUid, nowMs, onOpen }: Props) {
  const waiting = child.status !== 'connected';
  const today = useTodayCounts(parentUid, child.id, !waiting, nowMs);
  const { pill, detail, label } = describePresence(child, nowMs);
  const alert = getChildAlerts(child, nowMs)[0];
  const initial = child.name.trim().charAt(0).toUpperCase() || '?';

  return (
    <Pressable
      testID={`child-card-${child.id}`}
      onPress={() => onOpen(child)}
      accessibilityRole="button"
      accessibilityLabel={`${child.name}, ${label}${
        alert ? `, ${alert.title}` : ''
      }`}
      accessibilityHint="Opens details"
      style={({ pressed }) => [
        styles.card,
        alert?.tone === 'danger' && styles.cardDanger,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.main}>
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
          {!waiting && today ? (
            <Text style={styles.meta} testID={`child-today-${child.id}`}>
              {formatTodayCounts(today)}
            </Text>
          ) : null}
          {!waiting && today && today.screenTimeMs > 0 ? (
            <Text style={styles.meta} testID={`child-screen-time-${child.id}`}>
              {`Screen time: ${formatDuration(today.screenTimeMs)}`}
            </Text>
          ) : null}
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>
      {alert ? (
        <View
          style={[
            styles.alert,
            alert.tone === 'danger' ? styles.alertDanger : styles.alertWarning,
          ]}
          testID={`child-alert-${child.id}`}
        >
          <Text
            style={[
              styles.alertTitle,
              alert.tone === 'danger'
                ? styles.alertTextDanger
                : styles.alertTextWarning,
            ]}
          >
            {alert.title}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    marginBottom: spacing.sm + 4,
    overflow: 'hidden',
  },
  cardDanger: {
    borderColor: colors.dangerBorder,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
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
  chevron: {
    fontSize: 28,
    color: colors.textMuted,
    marginLeft: spacing.sm,
  },
  alert: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
  },
  alertDanger: {
    backgroundColor: colors.dangerLight,
    borderTopColor: colors.dangerBorder,
  },
  alertWarning: {
    backgroundColor: colors.warningLight,
    borderTopColor: colors.warningBorder,
  },
  alertTitle: {
    ...typography.caption,
    fontWeight: '600',
  },
  alertTextDanger: {
    color: colors.danger,
  },
  alertTextWarning: {
    color: colors.warning,
  },
});
