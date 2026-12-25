import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import type { DayHistoryEntry } from '../../reports/useDayHistory';
import { formatDuration, formatLimit } from '../../reports/formatDuration';
import { SmoothBar } from '../../shared/components';
import { colors, fonts, spacing, typography } from '../../theme';

const CHART_HEIGHT = 130;
/** Room for the number above the tallest bar. */
const VALUE_HEIGHT = 20;
const BAR_LIGHT = '#8495D6';
const BAR_HIDDEN = '#EE8595';
const LIMIT_LINE = '#7C88B8';

type BarChartProps = {
  days: DayHistoryEntry[];
  /** Height of each bar. */
  value: (entry: DayHistoryEntry) => number;
  /** Pink part at the top of each bar (optional). */
  part?: (entry: DayHistoryEntry) => number;
  /** Text above each bar. */
  valueLabel: (entry: DayHistoryEntry) => string;
  /** Screen-reader text for each bar. */
  describe: (entry: DayHistoryEntry) => string;
  /** Daily limit in the same unit as `value`; 0 = none. */
  limit: number;
  limitLabel: string;
  legend: { label: string; color: string }[];
  testID: string;
};

/** A bar for each day, oldest first, with the daily limit as a dashed line. */
function DayBarChart({
  days,
  value,
  part,
  valueLabel,
  describe,
  limit,
  limitLabel,
  legend,
  testID,
}: BarChartProps) {
  const highest = Math.max(0, ...days.map(value));
  // A limit far above every bar would squash them flat: leave the line out.
  const showLimit = limit > 0 && limit <= highest * 2;
  const max = Math.max(1, highest, showLimit ? limit : 0);

  return (
    <View testID={testID}>
      <View style={styles.bars}>
        {days.map((entry, index) => {
          const amount = value(entry);
          const partPercent =
            part && amount > 0
              ? (Math.min(part(entry), amount) / amount) * 100
              : 0;
          const isToday = index === days.length - 1;
          return (
            <View
              key={entry.day}
              style={styles.column}
              accessible
              accessibilityLabel={describe(entry)}
              testID={`${testID}-${entry.day}`}
            >
              <View style={styles.track}>
                <Text
                  style={styles.value}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {valueLabel(entry)}
                </Text>
                <SmoothBar
                  axis="y"
                  length={CHART_HEIGHT}
                  percent={(amount / max) * 100}
                  style={[
                    styles.bar,
                    {
                      backgroundColor:
                        part || isToday ? colors.primary : BAR_LIGHT,
                    },
                  ]}
                >
                  <View
                    style={[styles.partBar, { height: `${partPercent}%` }]}
                  />
                </SmoothBar>
                {showLimit ? (
                  <View
                    style={[
                      styles.limitLine,
                      { bottom: (limit / max) * CHART_HEIGHT },
                    ]}
                    pointerEvents="none"
                  >
                    <DashedLine />
                  </View>
                ) : null}
              </View>
              <Text
                style={[styles.day, isToday && styles.today]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {entry.label}
              </Text>
            </View>
          );
        })}
      </View>
      {legend.length > 0 || showLimit ? (
        <View style={styles.legend}>
          {legend.map(item => (
            <View key={item.label} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: item.color }]} />
              <Text style={styles.legendText}>{item.label}</Text>
            </View>
          ))}
          {showLimit ? (
            <View style={styles.legendItem} testID={`${testID}-limit`}>
              <View style={styles.legendLine}>
                <DashedLine />
              </View>
              <Text style={styles.legendText}>{limitLabel}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function DashedLine() {
  return (
    <Svg width="100%" height={2}>
      <Line
        x1="0"
        y1="1"
        x2="100%"
        y2="1"
        stroke={LIMIT_LINE}
        strokeWidth={2}
        strokeDasharray="5 4"
      />
    </Svg>
  );
}

/** Shorts per day: the pink part of each bar is hidden Shorts. */
export function WeekChart({
  days,
  limit,
}: {
  days: DayHistoryEntry[];
  /** Shorts allowed per day; 0 = no limit. */
  limit: number;
}) {
  return (
    <DayBarChart
      days={days}
      value={entry => entry.seen}
      part={entry => entry.hidden}
      valueLabel={entry => String(entry.seen)}
      describe={entry =>
        `${entry.label}: ${entry.seen} Shorts, ${entry.hidden} hidden`
      }
      limit={limit}
      limitLabel={`Limit ${limit}`}
      legend={[
        { label: 'Watched', color: colors.primary },
        { label: 'Hidden', color: BAR_HIDDEN },
      ]}
      testID="week-chart"
    />
  );
}

/** Hours on screen per day, e.g. "2.5h" above a bar. */
function hoursLabel(ms: number): string {
  if (ms <= 0) {
    return '0';
  }
  const hours = ms / 3600000;
  return hours < 1 ? `${Math.round(ms / 60000)}m` : `${hours.toFixed(1)}h`;
}

/** Screen time per day. */
export function ScreenTimeChart({
  days,
  limitMs,
}: {
  days: DayHistoryEntry[];
  /** Screen time allowed per day; 0 = no limit. */
  limitMs: number;
}) {
  return (
    <DayBarChart
      days={days}
      value={entry => entry.screenTimeMs}
      valueLabel={entry => hoursLabel(entry.screenTimeMs)}
      describe={entry =>
        `${entry.label}: ${formatDuration(entry.screenTimeMs)} screen time`
      }
      limit={limitMs}
      limitLabel={`Limit ${formatLimit(limitMs / 60000)}`}
      legend={[]}
      testID="screen-chart"
    />
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: 'row',
  },
  column: {
    flex: 1,
  },
  track: {
    height: CHART_HEIGHT + VALUE_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  value: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary,
    marginBottom: 3,
    // On top of the limit line, so the line never crosses the number.
    zIndex: 1,
    paddingHorizontal: 3,
    backgroundColor: colors.peach,
  },
  bar: {
    width: 24,
    borderRadius: 8,
    overflow: 'hidden',
  },
  partBar: {
    width: '100%',
    backgroundColor: BAR_HIDDEN,
  },
  limitLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
  },
  day: {
    ...typography.caption,
    fontFamily: fonts.medium,
    textAlign: 'center',
    marginTop: 6,
  },
  today: {
    fontFamily: fonts.extraBold,
    color: colors.primary,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: spacing.xs,
    marginTop: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
    marginRight: 6,
  },
  legendLine: {
    width: 22,
    height: 2,
    marginRight: 6,
  },
  legendText: {
    ...typography.caption,
  },
});
