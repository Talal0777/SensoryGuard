import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { GivePhoneCard } from '../../childMode/components/GivePhoneCard';
import { InfoCard } from '../../childMode/components/InfoCard';
import { PhoneSplit } from '../../childMode/components/PhoneSplit';
import { useChildMode } from '../../childMode/useChildMode';
import { useTabBarSpace } from '../../navigation/TabBar';
import type { ParentTabScreenProps } from '../../navigation/types';
import type { ChildRecord } from '../../family/types';
import { formatDuration, formatLimit } from '../../reports/formatDuration';
import { todayCounts } from '../../reports/dayHistory';
import {
  FormMessage,
  HeroScreen,
  Icon,
  IconBadge,
  ListRow,
  PastelCard,
  PersonAvatar,
  PrimaryButton,
  SmoothBar,
  Stat,
  TEXT_CIRCLES,
  type IconName,
} from '../../shared/components';
import {
  colors,
  fonts,
  pastels,
  radius,
  shadows,
  spacing,
  typography,
  type PastelName,
} from '../../theme';
import { getChildAlerts } from '../childAlerts';
import { ChildSwitcher } from '../components/ChildSwitcher';
import { LinkPhoneCard } from '../components/LinkPhoneCard';
import { useFamily } from '../FamilyProvider';

type Props = ParentTabScreenProps<'Home'>;

/** The selected child today, with shortcuts to the limits and the phone. */
export function ParentHomeScreen({ navigation }: Props) {
  const { loading, error, selected } = useFamily();

  if (loading || !selected) {
    return (
      <Welcome
        loading={loading}
        error={error}
        onAddChild={() => navigation.navigate('AddChild')}
        onGivePhone={() => navigation.navigate('GivePhone')}
      />
    );
  }
  // A child without a phone who uses Child mode has the same numbers.
  return selected.status === 'connected' || selected.usesChildMode ? (
    // The key starts fresh for each child, so numbers never mix.
    <LinkedChild key={selected.id} child={selected} navigation={navigation} />
  ) : (
    <WaitingChild key={selected.id} child={selected} navigation={navigation} />
  );
}

/** Child mode had to end by itself, so the parent must know. */
function DataLostNotice() {
  const { status } = useChildMode();
  return status?.dataLost ? (
    <InfoCard
      tone="orange"
      icon="warning"
      title="Child mode data was damaged"
      text="What SensoryGuard had saved on this phone could not be read. If Child mode was on, it has ended, and some of its numbers may be missing."
      testID="data-lost"
    />
  ) : null;
}

/** Home before any child is added (and while the children load). */
function Welcome({
  loading,
  error,
  onAddChild,
  onGivePhone,
}: {
  loading: boolean;
  error: string | null;
  onAddChild: () => void;
  onGivePhone: () => void;
}) {
  const { profile } = useAuth();
  const bottomSpace = useTabBarSpace();
  const firstName = profile?.displayName?.trim().split(/\s+/)[0];

  return (
    <HeroScreen
      testID="parent-home"
      circles={TEXT_CIRCLES}
      bottomSpace={bottomSpace}
      header={
        <View style={styles.welcome}>
          <Text style={styles.welcomeTitle}>
            {firstName ? `Hi, ${firstName}` : 'Welcome'}
          </Text>
          <Text style={styles.welcomeText}>
            Keep your children safer on YouTube Shorts.
          </Text>
        </View>
      }
    >
      <FormMessage message={error} testID="children-error" />
      {loading ? (
        <ActivityIndicator
          color={colors.primary}
          size="large"
          style={styles.loader}
          testID="children-loading"
        />
      ) : error ? null : (
        <View style={styles.empty} testID="children-empty">
          <View style={styles.people}>
            <PersonAvatar look="boy" background={pastels.pink.to} size={88} />
            <View style={styles.secondPerson}>
              <PersonAvatar
                look="girl"
                background={pastels.lavender.to}
                size={88}
              />
            </View>
          </View>
          <Text style={styles.emptyTitle}>No children yet</Text>
          <Text style={styles.emptyText}>
            Add your child, then scan the code with their phone to start
            protecting it.
          </Text>
          <PrimaryButton
            testID="add-first-child-button"
            title="Add child"
            onPress={onAddChild}
            style={styles.emptyButton}
          />
          <View style={styles.givePhone}>
            <GivePhoneCard onPress={onGivePhone} />
          </View>
        </View>
      )}
    </HeroScreen>
  );
}

type ChildProps = {
  child: ChildRecord;
  navigation: Props['navigation'];
};

/** A child whose phone is not linked (yet, or any more). */
function WaitingChild({ child, navigation }: ChildProps) {
  const { error } = useFamily();
  const bottomSpace = useTabBarSpace();
  return (
    <HeroScreen
      testID="parent-home"
      bottomSpace={bottomSpace}
      header={
        <>
          <ChildSwitcher child={child} variant="card" />
          <Text style={styles.waitingTitle}>Almost there</Text>
          <Text style={styles.heroCaption}>
            {`${child.name}'s phone is not linked yet.`}
          </Text>
        </>
      }
    >
      <FormMessage message={error} testID="children-error" />
      <DataLostNotice />
      <GivePhoneCard
        onPress={() => navigation.navigate('GivePhone', { childId: child.id })}
      />
      <LinkPhoneCard
        childName={child.name}
        onShowCode={() =>
          navigation.navigate('AddChild', {
            childId: child.id,
            childName: child.name,
          })
        }
      />
      <View style={styles.waitingRow}>
        <ListRow
          testID="child-details-row"
          icon="edit"
          title="Rename or remove"
          subtitle={`Change ${child.name}'s name, or remove this child`}
          arrow
          onPress={() =>
            navigation.navigate('ChildDetail', { childId: child.id })
          }
        />
      </View>
    </HeroScreen>
  );
}

function LinkedChild({ child, navigation }: ChildProps) {
  const { nowMs, statusMs, error } = useFamily();
  const bottomSpace = useTabBarSpace();
  const today = todayCounts(child, nowMs);
  const alerts = getChildAlerts(child, statusMs);

  const openLimits = () => navigation.navigate('Limits', { childId: child.id });
  const shortsLeft = Math.max(0, child.dailyLimit - today.seen);

  return (
    <HeroScreen
      testID="parent-home"
      bottomSpace={bottomSpace}
      headerStyle={styles.linkedHeader}
      sheetStyle={styles.linkedSheet}
      header={
        <>
          <ChildSwitcher child={child} variant="card" />
          <ScreenTimeToday child={child} screenTimeMs={today.screenTimeMs} />
        </>
      }
    >
      <View style={styles.stats}>
        <Stat
          icon="shorts"
          value={String(today.seen)}
          label="Shorts watched"
          testID="home-seen"
        />
        <Stat
          icon="hidden"
          value={String(today.hidden)}
          label="Hidden"
          testID="home-hidden"
        />
        <Stat
          icon="check"
          value={child.dailyLimit === 0 ? 'No limit' : String(shortsLeft)}
          label={child.dailyLimit === 0 ? 'Shorts a day' : 'Shorts left'}
          testID="home-left"
        />
      </View>

      <FormMessage message={error} testID="children-error" />
      <DataLostNotice />

      {alerts.length > 0 ? (
        <PastelCard
          tone={alerts[0].tone === 'danger' ? 'pink' : 'orange'}
          style={styles.alert}
          testID="home-alert"
          onPress={() => navigation.navigate('Alerts')}
          accessibilityLabel={alerts[0].title}
          accessibilityHint="Opens alerts"
        >
          <IconBadge
            icon="warning"
            color={alerts[0].tone === 'danger' ? colors.danger : colors.warning}
            size={40}
          />
          <View style={styles.alertText}>
            <Text style={styles.alertTitle}>{alerts[0].title}</Text>
            {alerts.length > 1 ? (
              <Text style={styles.alertMore}>
                {`and ${alerts.length - 1} more`}
              </Text>
            ) : null}
          </View>
          <Icon name="right" size={20} color={colors.textPrimary} />
        </PastelCard>
      ) : null}

      <GivePhoneCard
        onPress={() => navigation.navigate('GivePhone', { childId: child.id })}
      />
      <PhoneSplit
        child={child}
        nowMs={nowMs}
        statusMs={statusMs}
        onOpenHistory={() =>
          navigation.navigate('ChildModeHistory', { childId: child.id })
        }
      />

      <View style={styles.tiles}>
        <Tile
          tone="pink"
          icon="shorts"
          title="Shorts limit"
          value={
            child.dailyLimit === 0 ? 'No limit' : `${child.dailyLimit} a day`
          }
          onPress={openLimits}
          testID="tile-shorts-limit"
        />
        <Tile
          tone="orange"
          icon="clock"
          title="Screen time limit"
          value={
            child.screenTimeLimit === 0
              ? 'No limit'
              : `${formatLimit(child.screenTimeLimit)} a day`
          }
          onPress={openLimits}
          testID="tile-screen-limit"
        />
      </View>
      <View style={styles.tiles}>
        <Tile
          tone="lavender"
          icon="star"
          title="Demo mode"
          value={child.demoMode ? 'On' : 'Off'}
          onPress={openLimits}
          testID="tile-demo"
        />
        {child.status === 'connected' ? (
          <Tile
            tone={child.protectionOn === false ? 'pink' : 'green'}
            icon={child.protectionOn === false ? 'warning' : 'shield'}
            title="Protection"
            value={
              child.protectionOn === null
                ? 'Not reported yet'
                : child.protectionOn
                ? 'On'
                : 'Off'
            }
            onPress={() =>
              navigation.navigate('ChildDetail', { childId: child.id })
            }
            testID="tile-protection"
          />
        ) : (
          <Tile
            tone="green"
            icon="phone"
            title={`${child.name}'s own phone`}
            value="Not linked"
            onPress={() =>
              navigation.navigate('ChildDetail', { childId: child.id })
            }
            testID="tile-own-phone"
          />
        )}
      </View>
    </HeroScreen>
  );
}

/** The large number: today's screen time, and how much is left. */
function ScreenTimeToday({
  child,
  screenTimeMs,
}: {
  child: ChildRecord;
  screenTimeMs: number;
}) {
  if (child.usageAccessOn === false) {
    return (
      <View style={styles.today} testID="home-screen-time-off">
        <Text style={styles.offTitle}>Screen time is off</Text>
        <Text style={[styles.heroCaption, styles.offText]}>
          {`Turn it on in the SensoryGuard app on ${child.name}'s phone.`}
        </Text>
      </View>
    );
  }

  const limitMs = child.screenTimeLimit * 60000;
  const used = screenTimeMs ?? 0;
  const percent = limitMs > 0 ? Math.min(100, (used / limitMs) * 100) : 0;
  return (
    <View style={styles.today}>
      <Text
        style={styles.bigNumber}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
        testID="home-screen-time"
      >
        {screenTimeMs === null ? '–' : formatDuration(screenTimeMs)}
      </Text>
      <Text style={styles.heroCaption}>Screen time today</Text>
      {limitMs > 0 ? (
        <View style={styles.track}>
          <SmoothBar percent={percent} style={styles.progress} />
        </View>
      ) : null}
      <Text style={styles.limitText} testID="home-screen-limit">
        {limitMs === 0
          ? 'No daily limit'
          : used >= limitMs
          ? `Daily limit of ${formatLimit(child.screenTimeLimit)} reached`
          : `${formatDuration(limitMs - used)} left of ${formatLimit(
              child.screenTimeLimit,
            )}`}
      </Text>
    </View>
  );
}

function Tile({
  tone,
  icon,
  title,
  value,
  onPress,
  testID,
}: {
  tone: PastelName;
  icon: IconName;
  title: string;
  value: string;
  onPress: () => void;
  testID: string;
}) {
  const { ink } = pastels[tone];
  return (
    <PastelCard
      tone={tone}
      style={styles.tile}
      onPress={onPress}
      accessibilityLabel={`${title}, ${value}`}
      testID={testID}
    >
      <IconBadge icon={icon} color={ink} />
      <View style={styles.tileText}>
        <Text style={styles.tileTitle}>{title}</Text>
        <Text style={[styles.tileValue, { color: ink }]}>{value}</Text>
      </View>
    </PastelCard>
  );
}

/** How far the numbers card reaches up into the navy header. */
const STATS_OVERLAP = 60;

const styles = StyleSheet.create({
  welcome: {
    paddingTop: spacing.xl,
    paddingRight: 72,
  },
  welcomeTitle: {
    ...typography.title,
    fontSize: 34,
    lineHeight: 42,
    color: colors.textOnPrimary,
  },
  welcomeText: {
    ...typography.body,
    color: colors.textOnPrimarySoft,
    marginTop: spacing.xs,
  },
  loader: {
    marginVertical: spacing.xxl,
  },
  empty: {
    alignItems: 'center',
    paddingTop: spacing.md,
  },
  people: {
    flexDirection: 'row',
  },
  secondPerson: {
    marginLeft: -20,
  },
  emptyTitle: {
    ...typography.heading,
    marginTop: spacing.md,
  },
  emptyText: {
    ...typography.body,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginHorizontal: spacing.md,
  },
  emptyButton: {
    alignSelf: 'stretch',
    marginTop: spacing.lg,
  },
  givePhone: {
    alignSelf: 'stretch',
    marginTop: 12,
  },
  waitingTitle: {
    ...typography.title,
    color: colors.textOnPrimary,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  waitingRow: {
    marginTop: 12,
  },
  linkedHeader: {
    paddingBottom: radius.sheet + STATS_OVERLAP + spacing.sm,
  },
  linkedSheet: {
    paddingTop: 0,
  },
  today: {
    alignItems: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  bigNumber: {
    ...typography.display,
    color: colors.textOnPrimary,
    textAlign: 'center',
  },
  offTitle: {
    ...typography.title,
    color: colors.textOnPrimary,
    textAlign: 'center',
  },
  offText: {
    marginHorizontal: 44,
  },
  heroCaption: {
    ...typography.body,
    fontSize: 15,
    color: colors.textOnPrimarySoft,
    textAlign: 'center',
  },
  track: {
    width: '80%',
    height: 10,
    borderRadius: 5,
    marginTop: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'hidden',
  },
  progress: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: colors.accent,
  },
  limitText: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textOnPrimary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  stats: {
    flexDirection: 'row',
    marginTop: -STATS_OVERLAP,
    marginBottom: 12,
    paddingVertical: 14,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingVertical: 12,
  },
  alertText: {
    flex: 1,
    marginHorizontal: 12,
  },
  alertTitle: {
    ...typography.label,
  },
  alertMore: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  tiles: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  tile: {
    flex: 1,
    minHeight: 150,
    justifyContent: 'space-between',
  },
  tileText: {
    marginTop: 12,
  },
  tileTitle: {
    ...typography.label,
    fontSize: 17,
  },
  tileValue: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
});
