import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  ChildAvatar,
  HeroScreen,
  PrimaryButton,
  SmoothBar,
  Stat,
} from '../../shared/components';
import { formatDuration } from '../../reports/formatDuration';
import { formatTimeRange } from '../../reports/formatTime';
import { colors, radius, shadows, spacing, typography } from '../../theme';
import { useChildModeGate } from '../ChildModeGate';
import { InfoCard } from '../components/InfoCard';
import { unprotectedMs } from '../gaps';
import { forgetAccount } from '../passwordStop';
import { useChildMode } from '../useChildMode';

const MAX_APPS = 5;

/** Shown once, right after the parent stopped Child mode. */
export function SummaryScreen() {
  const { finish } = useChildModeGate();
  const { status, failed } = useChildMode();

  useEffect(forgetAccount, []);

  const session = status?.sessions.find(({ endedAtMs }) => endedAtMs > 0);
  const child = status?.children.find(({ id }) => id === session?.childId);
  const offMs = session ? unprotectedMs(session) : 0;
  const longest = Math.max(1, ...(session?.apps ?? []).map(({ ms }) => ms));

  return (
    <HeroScreen
      testID="summary"
      headerStyle={session ? styles.header : undefined}
      sheetStyle={session ? styles.sheet : undefined}
      header={
        <View style={styles.top}>
          {session ? (
            <>
              <ChildAvatar childId={session.childId} size={72} ring />
              <Text
                style={styles.bigNumber}
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.2}
                testID="summary-time"
              >
                {formatDuration(session.screenTimeMs)}
              </Text>
              <Text style={styles.caption} testID="summary-range">
                {`${session.childName} used your phone, ${formatTimeRange(
                  session.startedAtMs,
                  session.endedAtMs,
                )}`}
              </Text>
            </>
          ) : (
            <Text style={styles.title} accessibilityRole="header">
              Child mode is off
            </Text>
          )}
        </View>
      }
    >
      {session ? (
        <>
          <View style={styles.stats}>
            <Stat
              icon="shorts"
              value={String(session.seen)}
              label="Shorts watched"
              testID="summary-seen"
            />
            <Stat
              icon="hidden"
              value={String(session.hidden)}
              label="Hidden"
              testID="summary-hidden"
            />
            <Stat
              icon="check"
              value={
                child?.dailyLimit
                  ? String(Math.max(0, child.dailyLimit - child.seenToday))
                  : 'No limit'
              }
              label={child?.dailyLimit ? 'Shorts left' : 'Shorts a day'}
              testID="summary-left"
            />
          </View>

          {offMs > 0 ? (
            <InfoCard
              tone="orange"
              icon="warning"
              title={`Protection was off for ${formatDuration(offMs)}`}
              text="In that time Shorts were not counted, and other apps may have been open."
              testID="summary-protection-off"
            />
          ) : null}

          <Text style={styles.heading}>Apps used</Text>
          {session.apps.length === 0 ? (
            <Text style={styles.noApps}>No apps were used.</Text>
          ) : (
            session.apps.slice(0, MAX_APPS).map(app => (
              <View
                key={app.packageName}
                style={styles.app}
                accessible
                testID={`summary-app-${app.packageName}`}
              >
                <View style={styles.appRow}>
                  <Text style={styles.appName} numberOfLines={1}>
                    {app.name}
                  </Text>
                  <Text style={styles.appTime}>{formatDuration(app.ms)}</Text>
                </View>
                <View style={styles.track}>
                  <SmoothBar
                    percent={(app.ms / longest) * 100}
                    style={styles.bar}
                  />
                </View>
              </View>
            ))
          )}
          <View style={styles.gap} />
        </>
      ) : status || failed ? null : (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      )}

      <InfoCard
        tone="green"
        icon="shield"
        title="Your phone is back to normal"
        text="SensoryGuard has stopped counting here"
      />
      <View style={styles.spacer} />
      <PrimaryButton testID="summary-done" title="Done" onPress={finish} />
    </HeroScreen>
  );
}

/** How far the numbers card reaches up into the navy header. */
const STATS_OVERLAP = 60;

const styles = StyleSheet.create({
  header: {
    paddingBottom: radius.sheet + STATS_OVERLAP + spacing.sm,
  },
  sheet: {
    paddingTop: 0,
  },
  top: {
    alignItems: 'center',
    paddingTop: spacing.sm,
  },
  title: {
    ...typography.title,
    color: colors.textOnPrimary,
  },
  bigNumber: {
    ...typography.display,
    color: colors.textOnPrimary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  caption: {
    ...typography.body,
    fontSize: 15,
    color: colors.textOnPrimarySoft,
    textAlign: 'center',
  },
  stats: {
    flexDirection: 'row',
    marginTop: -STATS_OVERLAP,
    marginBottom: spacing.lg,
    paddingVertical: 14,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  heading: {
    ...typography.heading,
  },
  noApps: {
    ...typography.body,
    fontSize: 15,
  },
  app: {
    marginTop: 12,
  },
  appRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  appName: {
    ...typography.label,
    fontSize: 15,
    flexShrink: 1,
  },
  appTime: {
    ...typography.body,
    fontSize: 15,
  },
  track: {
    height: 8,
    borderRadius: 4,
    marginTop: spacing.xs,
    backgroundColor: colors.primaryLight,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  gap: {
    height: spacing.lg,
  },
  loader: {
    marginVertical: spacing.xl,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.md,
  },
});
