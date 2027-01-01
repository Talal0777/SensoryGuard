import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatAgo } from '../../family/presence';
import {
  describeRunning,
  isSilent,
  lastHeardMs,
  sessionTotal,
} from '../../family/sessions';
import type { ChildSession } from '../../family/types';
import { formatDuration } from '../../reports/formatDuration';
import {
  formatDay,
  formatTime,
  formatTimeRange,
} from '../../reports/formatTime';
import { StatusPill } from '../../shared/components';
import { colors, fonts, radius, spacing, typography } from '../../theme';

const MAX_APPS = 5;

/** One time in Child mode: when, where, Shorts and apps. */
export function SessionCard({
  session,
  nowMs,
}: {
  session: ChildSession;
  nowMs: number;
}) {
  const { startedAtMs, endedAtMs, phoneModel, unprotectedMs } = session;
  const total = sessionTotal(session);
  const running = endedAtMs === null ? describeRunning(session, nowMs) : null;
  const sameDay =
    endedAtMs === null ||
    new Date(startedAtMs).toDateString() === new Date(endedAtMs).toDateString();

  return (
    <View style={styles.card} testID={`session-${session.id}`}>
      <View style={styles.row}>
        <Text style={styles.date}>
          {sameDay ? formatDay(startedAtMs) : 'Overnight'}
        </Text>
        {running ? (
          <StatusPill
            tone={running.live ? 'success' : 'neutral'}
            label={running.text}
          />
        ) : null}
      </View>
      <Text style={styles.text}>
        {endedAtMs === null
          ? `Started ${formatTime(startedAtMs)}`
          : formatTimeRange(startedAtMs, endedAtMs)}
        {` · ${phoneModel}`}
      </Text>
      <Text style={styles.numbers}>
        {`${total.seen} ${total.seen === 1 ? 'Short' : 'Shorts'} watched, ${
          total.hidden
        } hidden, ${formatDuration(total.screenTimeMs)}`}
      </Text>
      {total.topApps.length > 0 ? (
        <Text style={styles.text}>
          {`Apps: ${total.topApps
            .slice(0, MAX_APPS)
            .map(({ name, ms }) => `${name} ${formatDuration(ms)}`)
            .join(', ')}`}
        </Text>
      ) : null}
      {running && session.phone?.protectionOn === false ? (
        <Text style={styles.warning} testID={`session-${session.id}-off-now`}>
          {session.phone.protectionChangedAtMs
            ? `Protection was turned off ${formatAgo(
                session.phone.protectionChangedAtMs,
                nowMs,
              )}`
            : 'Protection is off'}
        </Text>
      ) : null}
      {running && isSilent(session, nowMs) ? (
        <Text style={styles.warning} testID={`session-${session.id}-silent`}>
          {`No report for ${formatAgo(lastHeardMs(session), nowMs).replace(
            / ago$/,
            '',
          )}. The phone may be switched off or offline, or SensoryGuard may have been stopped.`}
        </Text>
      ) : null}
      {unprotectedMs > 0 ? (
        <Text style={styles.warning} testID={`session-${session.id}-off`}>
          {`Protection was off for ${formatDuration(unprotectedMs)}`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  date: {
    ...typography.label,
    fontSize: 17,
  },
  text: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
  numbers: {
    ...typography.body,
    fontFamily: fonts.semiBold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  warning: {
    ...typography.caption,
    fontFamily: fonts.semiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.danger,
    marginTop: spacing.xs,
  },
});
