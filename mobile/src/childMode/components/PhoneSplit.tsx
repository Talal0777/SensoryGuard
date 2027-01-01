import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { describeRunning, runningSession } from '../../family/sessions';
import type { ChildRecord, DayCounts } from '../../family/types';
import { todaySplit } from '../../reports/dayHistory';
import { formatDuration } from '../../reports/formatDuration';
import { formatTime } from '../../reports/formatTime';
import { Icon, ListRow, type IconName } from '../../shared/components';
import { colors, radius, spacing, typography } from '../../theme';
import { InfoCard } from './InfoCard';

type Props = {
  child: ChildRecord;
  nowMs: number;
  /** The time to judge "On now" by (see FamilyProvider). */
  statusMs: number;
  onOpenHistory: () => void;
};

/**
 * Child mode in the parent's reports: whether the child has the phone now, how
 * today's total is made up, and the way to the history.
 */
export function PhoneSplit({ child, nowMs, statusMs, onOpenHistory }: Props) {
  if (!child.usesChildMode) {
    return null;
  }
  const running = runningSession(child);
  const state = running && describeRunning(running, statusMs);
  const { ownPhone, childMode } = todaySplit(child, nowMs);

  return (
    <>
      {running && state ? (
        <InfoCard
          tone={state.live ? 'green' : 'lavender'}
          icon="phone"
          title={
            state.live
              ? `${child.name} is using ${running.phoneModel}`
              : `${child.name} was given ${running.phoneModel}`
          }
          text={`In Child mode since ${formatTime(running.startedAtMs)}. ${
            state.live ? 'On now.' : `${state.text}.`
          }`}
          testID="child-mode-running"
        />
      ) : null}
      {child.status === 'connected' ? (
        <View style={styles.split} testID="phone-split">
          <Part
            icon="phone"
            title={`${child.name}'s phone`}
            counts={ownPhone}
            testID="split-own"
          />
          <Part
            icon="user"
            title="Your phone"
            counts={childMode}
            testID="split-child-mode"
          />
        </View>
      ) : null}
      <View style={styles.history}>
        <ListRow
          testID="open-history"
          icon="clock"
          title="Child mode history"
          subtitle="The last 7 days on your phone"
          arrow
          onPress={onOpenHistory}
        />
      </View>
    </>
  );
}

function Part({
  icon,
  title,
  counts,
  testID,
}: {
  icon: IconName;
  title: string;
  counts: DayCounts;
  testID: string;
}) {
  return (
    <View style={styles.part} accessible testID={testID}>
      <Icon name={icon} size={20} />
      <View style={styles.partText}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.text}>
          {`${counts.seen} ${
            counts.seen === 1 ? 'Short' : 'Shorts'
          }, ${formatDuration(counts.screenTimeMs)}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  split: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  part: {
    flexGrow: 1,
    flexBasis: 130,
    flexDirection: 'row',
    alignItems: 'center',
  },
  partText: {
    flex: 1,
    marginLeft: 10,
  },
  title: {
    ...typography.label,
    fontSize: 14,
    lineHeight: 20,
  },
  text: {
    ...typography.caption,
  },
  history: {
    marginBottom: spacing.sm + 4,
  },
});
