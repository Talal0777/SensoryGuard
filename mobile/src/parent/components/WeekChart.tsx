import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DayHistoryEntry } from '../../reports/useDayHistory';
import { formatDuration } from '../../reports/formatDuration';
import { colors, radius, spacing, typography } from '../../theme';

const CHART_HEIGHT = 120;

type BarChartProps = {
  days: DayHistoryEntry[];
  /** Height of each bar. */
  value: (entry: DayHistoryEntry) => number;
  /** Darker part at the bottom of each bar (optional). */
  part?: (entry: DayHistoryEntry) => number;
  /** Text above each bar. */
  valueLabel: (entry: DayHistoryEntry) => string;
  /** Screen-reader text for each bar. */
  describe: (entry: DayHistoryEntry) => string;
  legend: { label: string; dark: boolean }[];
  total: string;
  testID: string;
};

/** A bar for each day, oldest first, with a legend and a total underneath. */
function DayBarChart({
  days,
  value,
  part,
  valueLabel,
  describe,
  legend,
  total,
  testID,
}: BarChartProps) {
  const max = Math.max(1, ...days.map(value));

  return (
    <View testID={testID}>
      <View style={styles.bars}>
        {days.map(entry => {
          const amount = value(entry);
          const height = (amount / max) * CHART_HEIGHT;
          const partHeight =
            part && amount > 0
              ? (Math.min(part(entry), amount) / amount) * height
              : 0;
          return (
            <View
              key={entry.day}
              style={styles.column}
              accessible
              accessibilityLabel={describe(entry)}
              testID={`${testID}-${entry.day}`}
            >
              <Text style={styles.value} numberOfLines={1}>
                {valueLabel(entry)}
              </Text>
              <View style={styles.track}>
                <View style={[styles.bar, { height }]}>
                  <View style={[styles.partBar, { height: partHeight }]} />
                </View>
              </View>
              <Text style={styles.day}>{entry.label}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        {legend.map(item => (
          <React.Fragment key={item.label}>
            <View
              style={[
                styles.swatch,
                item.dark ? styles.swatchDark : styles.swatchLight,
              ]}
            />
            <Text style={styles.legendText}>{item.label}</Text>
          </React.Fragment>
        ))}
        <Text
          style={[styles.legendText, styles.total]}
          testID={`${testID}-total`}
        >
          {total}
        </Text>
      </View>
    </View>
  );
}

/** Shorts per day: the dark part of each bar is hidden Shorts. */
export function WeekChart({ days }: { days: DayHistoryEntry[] }) {
  const seen = days.reduce((sum, entry) => sum + entry.seen, 0);
  const hidden = days.reduce((sum, entry) => sum + entry.hidden, 0);
  return (
    <DayBarChart
      days={days}
      value={entry => entry.seen}
      part={entry => entry.hidden}
      valueLabel={entry => String(entry.seen)}
      describe={entry =>
        `${entry.label}: ${entry.seen} Shorts, ${entry.hidden} hidden`
      }
      legend={[
        { label: 'Watched', dark: false },
        { label: 'Hidden', dark: true },
      ]}
      total={`${seen} this week · ${hidden} hidden`}
      testID="week-chart"
    />
  );
}

/** Hours on screen per day, e.g. "2.5" above a bar. */
function hoursLabel(ms: number): string {
  if (ms <= 0) {
    return '0';
  }
  const hours = ms / 3600000;
  return hours < 1 ? `${Math.round(ms / 60000)}m` : `${hours.toFixed(1)}h`;
}

/** Screen time per day. */
export function ScreenTimeChart({ days }: { days: DayHistoryEntry[] }) {
  const total = days.reduce((sum, entry) => sum + entry.screenTimeMs, 0);
  const average = total / Math.max(1, days.length);
  return (
    <DayBarChart
      days={days}
      value={entry => entry.screenTimeMs}
      valueLabel={entry => hoursLabel(entry.screenTimeMs)}
      describe={entry =>
        `${entry.label}: ${formatDuration(entry.screenTimeMs)} screen time`
      }
      legend={[{ label: 'Screen time', dark: false }]}
      total={`Average ${formatDuration(average)} a day`}
      testID="screen-chart"
    />
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  value: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  track: {
    height: CHART_HEIGHT,
    width: 22,
    justifyContent: 'flex-end',
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  bar: {
    width: '100%',
    backgroundColor: colors.primaryBorder,
    justifyContent: 'flex-end',
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  partBar: {
    width: '100%',
    backgroundColor: colors.primary,
  },
  day: {
    ...typography.caption,
    marginTop: spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: spacing.md,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
    marginRight: 6,
  },
  swatchLight: {
    backgroundColor: colors.primaryBorder,
  },
  swatchDark: {
    backgroundColor: colors.primary,
  },
  legendText: {
    ...typography.caption,
    marginRight: spacing.md,
  },
  total: {
    marginLeft: 'auto',
    marginRight: 0,
    color: colors.textSecondary,
  },
});
