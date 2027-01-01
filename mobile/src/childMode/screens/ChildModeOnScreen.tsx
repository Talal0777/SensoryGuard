import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  ChildAvatar,
  FormMessage,
  HeroScreen,
  IconBadge,
  PastelCard,
  SecondaryButton,
  SmoothBar,
  StatusPill,
  TEXT_CIRCLES,
  type IconName,
} from '../../shared/components';
import { formatDuration, formatLimit } from '../../reports/formatDuration';
import {
  colors,
  pastels,
  radius,
  spacing,
  typography,
  type PastelName,
} from '../../theme';
import { useChildModeGate } from '../ChildModeGate';
import type { ChildModeScreenProps } from '../ChildModeNavigator';
import { InfoCard } from '../components/InfoCard';
import { useChildMode } from '../useChildMode';

/** Screen time grows, and a new day starts, without a message about it. */
const REFRESH_MS = 15 * 1000;

/** What the child sees when they open SensoryGuard while Child mode is on. */
export function ChildModeOnScreen({
  navigation,
}: ChildModeScreenProps<'ChildModeOn'>) {
  const { status, failed } = useChildMode(REFRESH_MS);
  const { confirmOff } = useChildModeGate();

  const over = status !== null && !status.running;
  useEffect(() => {
    if (over) {
      confirmOff();
    }
  }, [over, confirmOff]);

  const session = status?.running ? status.sessions[0] : undefined;
  const child = status?.children.find(({ id }) => id === session?.childId);

  return (
    <HeroScreen
      testID="child-mode-on"
      circles={TEXT_CIRCLES}
      header={
        <>
          <View style={styles.person}>
            {session ? (
              <ChildAvatar childId={session.childId} size={72} ring />
            ) : null}
            <View style={styles.personText}>
              <Text style={styles.name} accessibilityRole="header">
                {session ? `Hi, ${session.childName}` : 'Hi'}
              </Text>
              <StatusPill tone="success" label="Child mode is on" />
            </View>
          </View>
          <Text style={styles.subtitle}>
            SensoryGuard helps keep YouTube Shorts safe on this phone.
          </Text>
        </>
      }
    >
      {status && session ? (
        <>
          <Text style={styles.heading}>Left for today</Text>
          <Left
            tone="orange"
            icon="shorts"
            used={status.seenToday}
            limit={child?.dailyLimit ?? 0}
            testID="left-shorts"
            left={count => `${count} ${count === 1 ? 'Short' : 'Shorts'} left`}
            noLimit="No Shorts limit"
            usedText={
              child?.dailyLimit
                ? `You watched ${status.seenToday} of ${child.dailyLimit}`
                : `You watched ${status.seenToday} today`
            }
          />
          <Left
            tone="pink"
            icon="clock"
            used={status.screenTimeTodayMs}
            limit={(child?.screenTimeLimitMinutes ?? 0) * 60000}
            testID="left-screen-time"
            left={ms => `${formatDuration(ms)} left`}
            noLimit="No screen time limit"
            usedText={
              child?.screenTimeLimitMinutes
                ? `You used ${formatDuration(
                    status.screenTimeTodayMs,
                  )} of ${formatLimit(child.screenTimeLimitMinutes)}`
                : `You used ${formatDuration(status.screenTimeTodayMs)} today`
            }
          />
          {child?.demoMode ? (
            <InfoCard
              tone="lavender"
              icon="star"
              text="Demo mode is on: every Short is covered."
            />
          ) : null}
          {status.accessibilityEnabled && status.usageAccessEnabled ? null : (
            <InfoCard
              tone="orange"
              icon="warning"
              text="Protection is off. Please give the phone to your parent."
              testID="protection-off"
            />
          )}
          <InfoCard
            tone="lavender"
            icon="info"
            text="Your parent can see your Shorts and screen time each day, and can set daily limits."
          />
        </>
      ) : failed ? (
        <FormMessage message="Could not read this phone. Close SensoryGuard and open it again." />
      ) : (
        <ActivityIndicator
          color={colors.primary}
          size="large"
          style={styles.loader}
          testID="child-mode-loading"
        />
      )}
      <View style={styles.spacer} />
      <SecondaryButton
        testID="i-am-the-parent"
        title="I'm the parent"
        onPress={() => navigation.navigate('EnterPin')}
      />
    </HeroScreen>
  );
}

type LeftProps = {
  tone: PastelName;
  icon: IconName;
  used: number;
  /** 0 = no limit. */
  limit: number;
  left: (amount: number) => string;
  noLimit: string;
  usedText: string;
  testID: string;
};

/** One limit: what is left of it, and how much was used. */
function Left({
  tone,
  icon,
  used,
  limit,
  left,
  noLimit,
  usedText,
  testID,
}: LeftProps) {
  const { ink } = pastels[tone];
  return (
    <PastelCard tone={tone} style={styles.card}>
      <View style={styles.cardRow} accessible testID={testID}>
        <IconBadge icon={icon} color={ink} />
        <View style={styles.cardText}>
          <Text style={styles.cardTitle}>
            {limit > 0 ? left(Math.max(0, limit - used)) : noLimit}
          </Text>
          <Text style={styles.cardCaption}>{usedText}</Text>
        </View>
      </View>
      {limit > 0 ? (
        <View style={styles.track}>
          <SmoothBar
            percent={Math.min(100, (used / limit) * 100)}
            style={[styles.bar, { backgroundColor: ink }]}
          />
        </View>
      ) : null}
    </PastelCard>
  );
}

const styles = StyleSheet.create({
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  personText: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    ...typography.title,
    color: colors.textOnPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textOnPrimarySoft,
    marginTop: spacing.sm,
  },
  heading: {
    ...typography.heading,
    marginBottom: 12,
  },
  loader: {
    marginVertical: spacing.xxl,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
  card: {
    marginBottom: 12,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardText: {
    flex: 1,
    marginLeft: 14,
  },
  cardTitle: {
    ...typography.heading,
  },
  cardCaption: {
    ...typography.caption,
    fontSize: 14,
    color: colors.textPrimary,
  },
  track: {
    height: 8,
    borderRadius: radius.sm / 2,
    marginTop: 12,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: radius.sm / 2,
  },
});
