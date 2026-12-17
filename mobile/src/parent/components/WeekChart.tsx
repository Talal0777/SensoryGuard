import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DayHistoryEntry } from '../../reports/useDayHistory';
import { colors, radius, spacing, typography } from '../../theme';

const CHART_HEIGHT = 120;

/** Bar chart of Shorts per day: the dark part of each bar is hidden Shorts. */
export function WeekChart({ days }: { days: DayHistoryEntry[] }) {
  const max = Math.max(1, ...days.map(entry => entry.seen));
  const total = days.reduce((sum, entry) => sum + entry.seen, 0);
  const hidden = days.reduce((sum, entry) => sum + entry.hidden, 0);

  return (
    <View testID="week-chart">
      <View style={styles.bars}>
        {days.map(entry => {
          const height = (entry.seen / max) * CHART_HEIGHT;
          const hiddenHeight =
            entry.seen > 0
              ? (Math.min(entry.hidden, entry.seen) / entry.seen) * height
              : 0;
          return (
            <View
              key={entry.day}
              style={styles.column}
              accessible
              accessibilityLabel={`${entry.label}: ${entry.seen} Shorts, ${entry.hidden} hidden`}
              testID={`week-chart-${entry.day}`}
            >
              <Text style={styles.value}>{entry.seen}</Text>
              <View style={styles.track}>
                <View style={[styles.bar, { height }]}>
                  <View style={[styles.hiddenBar, { height: hiddenHeight }]} />
                </View>
              </View>
              <Text style={styles.day}>{entry.label}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.legend}>
        <View style={[styles.swatch, styles.swatchSeen]} />
        <Text style={styles.legendText}>Watched</Text>
        <View style={[styles.swatch, styles.swatchHidden]} />
        <Text style={styles.legendText}>Hidden</Text>
        <Text style={[styles.legendText, styles.total]} testID="week-total">
          {`${total} this week · ${hidden} hidden`}
        </Text>
      </View>
    </View>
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
  hiddenBar: {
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
  swatchSeen: {
    backgroundColor: colors.primaryBorder,
  },
  swatchHidden: {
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
