import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PhoneSplit } from '../../childMode/components/PhoneSplit';
import { useTabBarSpace } from '../../navigation/TabBar';
import type { ParentTabScreenProps } from '../../navigation/types';
import type { AppUsage, ChildRecord } from '../../family/types';
import { formatDuration, formatLimit } from '../../reports/formatDuration';
import { weekHistory } from '../../reports/dayHistory';
import {
  FormMessage,
  HeroScreen,
  IconBadge,
  PastelCard,
  PrimaryButton,
  SmoothBar,
} from '../../shared/components';
import {
  colors,
  fonts,
  pastels,
  radius,
  spacing,
  typography,
  type PastelName,
} from '../../theme';
import { ChildSwitcher } from '../components/ChildSwitcher';
import { LinkPhoneCard } from '../components/LinkPhoneCard';
import { ScreenTimeChart, WeekChart } from '../components/WeekChart';
import { useFamily } from '../FamilyProvider';

type Props = ParentTabScreenProps<'Reports'>;
type Section = 'screen' | 'shorts';

const CIRCLES = [{ right: -52, top: -30, size: 140 }];

/** Screen time and Shorts of the selected child: today and the last week. */
export function ReportsScreen({ navigation }: Props) {
  const { loading, error, selected } = useFamily();
  const bottomSpace = useTabBarSpace();
  const [section, setSection] = useState<Section>('screen');

  if (selected && (selected.status === 'connected' || selected.usesChildMode)) {
    return (
      // The key starts fresh for each child, so numbers never mix.
      <Report
        key={selected.id}
        child={selected}
        section={section}
        onSection={setSection}
        onChangeLimit={() =>
          navigation.navigate('Limits', { childId: selected.id })
        }
        onOpenHistory={() =>
          navigation.navigate('ChildModeHistory', { childId: selected.id })
        }
      />
    );
  }

  return (
    <HeroScreen
      tone="peach"
      circles={CIRCLES}
      testID="reports"
      bottomSpace={bottomSpace}
      header={<Title child={selected} />}
    >
      <FormMessage message={error} />
      {loading ? (
        <ActivityIndicator
          color={colors.primary}
          size="large"
          style={styles.loader}
        />
      ) : selected ? (
        <LinkPhoneCard
          childName={selected.name}
          onShowCode={() =>
            navigation.navigate('AddChild', {
              childId: selected.id,
              childName: selected.name,
            })
          }
        />
      ) : error ? null : (
        <View testID="reports-empty">
          <Text style={styles.emptyText}>
            Add your child to see their screen time and Shorts here.
          </Text>
          <PrimaryButton
            title="Add child"
            onPress={() => navigation.navigate('AddChild')}
          />
        </View>
      )}
    </HeroScreen>
  );
}

function Title({ child }: { child: ChildRecord | null }) {
  return (
    <View style={styles.titleRow}>
      <Text style={styles.title} accessibilityRole="header">
        Reports
      </Text>
      {child ? <ChildSwitcher child={child} variant="chip" /> : null}
    </View>
  );
}

type ReportProps = {
  child: ChildRecord;
  section: Section;
  onSection: (section: Section) => void;
  onChangeLimit: () => void;
  onOpenHistory: () => void;
};

function Report({
  child,
  section,
  onSection,
  onChangeLimit,
  onOpenHistory,
}: ReportProps) {
  const { nowMs, statusMs, error } = useFamily();
  const bottomSpace = useTabBarSpace();
  const history = weekHistory(child, nowMs);
  const today = history[history.length - 1];

  const measured = child.usageAccessOn !== false;
  const limitMs = child.screenTimeLimit * 60000;
  const averageMs =
    history.reduce((sum, day) => sum + day.screenTimeMs, 0) / history.length;
  const seen = history.reduce((sum, day) => sum + day.seen, 0);
  const hidden = history.reduce((sum, day) => sum + day.hidden, 0);

  return (
    <HeroScreen
      tone="peach"
      circles={CIRCLES}
      testID="reports"
      bottomSpace={bottomSpace}
      header={
        <>
          <Title child={child} />
          <View style={styles.sections} accessibilityRole="tablist">
            <SectionTab
              title="Screen time"
              selected={section === 'screen'}
              onPress={() => onSection('screen')}
              testID="section-screen"
            />
            <SectionTab
              title="Shorts"
              selected={section === 'shorts'}
              onPress={() => onSection('shorts')}
              testID="section-shorts"
            />
          </View>

          {section === 'shorts' ? (
            <>
              <BigNumber
                value={`${today.seen} ${today.seen === 1 ? 'Short' : 'Shorts'}`}
                testID="report-seen-today"
              />
              <WeekChart days={history} limit={child.dailyLimit} />
              <View style={styles.facts}>
                <Fact
                  label="Watched, 7 days"
                  value={String(seen)}
                  color={colors.primary}
                  testID="week-seen"
                />
                <Fact
                  label="Hidden, 7 days"
                  value={String(hidden)}
                  color={colors.danger}
                  testID="week-hidden"
                />
                <Fact
                  label="Left today"
                  value={
                    child.dailyLimit === 0
                      ? 'No limit'
                      : String(Math.max(0, child.dailyLimit - today.seen))
                  }
                  testID="report-shorts-left"
                />
              </View>
            </>
          ) : measured ? (
            <>
              <BigNumber
                value={formatDuration(today.screenTimeMs)}
                testID="report-screen-today"
              />
              <ScreenTimeChart days={history} limitMs={limitMs} />
              <View style={styles.facts}>
                <Fact
                  label="Daily average"
                  value={formatDuration(averageMs)}
                  color={colors.primary}
                  testID="week-average"
                />
                <Fact
                  label="Left today"
                  value={
                    limitMs === 0
                      ? 'No limit'
                      : formatDuration(limitMs - today.screenTimeMs)
                  }
                  color={colors.danger}
                  testID="report-screen-left"
                />
              </View>
            </>
          ) : (
            <Text style={styles.notMeasured} testID="screen-time-off">
              {`Screen time is not measured yet. Turn on "Allow screen time" in the SensoryGuard app on ${child.name}'s phone.`}
            </Text>
          )}
        </>
      }
    >
      <FormMessage message={error} />
      <PhoneSplit
        child={child}
        nowMs={nowMs}
        statusMs={statusMs}
        onOpenHistory={onOpenHistory}
      />
      {section === 'screen' ? (
        <>
          {measured ? <TopApps apps={today.topApps} /> : null}
          <LimitCard
            tone="orange"
            icon="clock"
            title={
              limitMs === 0
                ? 'No screen time limit'
                : `${formatLimit(child.screenTimeLimit)} a day`
            }
            text={
              limitMs === 0
                ? 'Set a limit to cover apps when the time is used up.'
                : 'After that, apps are covered until midnight, except calls, messages and Settings.'
            }
            button={limitMs === 0 ? 'Set a limit' : 'Change limit'}
            onPress={onChangeLimit}
          />
        </>
      ) : (
        <LimitCard
          tone="lavender"
          icon="shorts"
          title={
            child.dailyLimit === 0
              ? 'No Shorts limit'
              : `${child.dailyLimit} Shorts a day`
          }
          text={
            child.dailyLimit === 0
              ? 'Set a limit to cover Shorts when it is reached.'
              : 'After that, every Short is covered until midnight.'
          }
          button={child.dailyLimit === 0 ? 'Set a limit' : 'Change limit'}
          onPress={onChangeLimit}
        />
      )}
    </HeroScreen>
  );
}

function SectionTab({
  title,
  selected,
  onPress,
  testID,
}: {
  title: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      style={[styles.section, selected && styles.sectionSelected]}
    >
      <Text
        style={[styles.sectionText, selected && styles.sectionTextSelected]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

function BigNumber({ value, testID }: { value: string; testID: string }) {
  return (
    <View style={styles.bigRow}>
      <Text
        style={styles.bigNumber}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
        testID={testID}
      >
        {value}
      </Text>
      <Text style={styles.bigCaption}>today</Text>
    </View>
  );
}

function Fact({
  label,
  value,
  color = colors.textPrimary,
  testID,
}: {
  label: string;
  value: string;
  color?: string;
  testID: string;
}) {
  return (
    <View style={styles.fact} accessible>
      <Text style={[styles.factLabel, { color }]}>{label}</Text>
      <Text style={styles.factValue} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

const APP_TONES: PastelName[] = ['pink', 'green', 'orange', 'lavender'];

function TopApps({ apps }: { apps: AppUsage[] }) {
  const longest = Math.max(1, ...apps.map(app => app.ms));
  return (
    <View style={styles.apps}>
      <Text style={styles.heading}>Most used apps today</Text>
      {apps.length === 0 ? (
        <Text style={styles.noApps}>No apps used yet today.</Text>
      ) : (
        <View testID="top-apps">
          {apps.slice(0, 5).map((app, index) => {
            const tone = pastels[APP_TONES[index % APP_TONES.length]];
            return (
              <View
                key={app.packageName}
                style={styles.app}
                accessible
                accessibilityLabel={`${app.name}, ${formatDuration(app.ms)}`}
                testID={`app-${app.packageName}`}
              >
                <View
                  style={[styles.appLetter, { backgroundColor: tone.to }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Text style={[styles.appLetterText, { color: tone.ink }]}>
                    {app.name.trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.appBody}>
                  <Text style={styles.appName} numberOfLines={1}>
                    {app.name}
                  </Text>
                  <View style={styles.appTrack}>
                    <SmoothBar
                      percent={(app.ms / longest) * 100}
                      style={styles.appBar}
                    />
                  </View>
                </View>
                <Text style={styles.appTime}>{formatDuration(app.ms)}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function LimitCard({
  tone,
  icon,
  title,
  text,
  button,
  onPress,
}: {
  tone: PastelName;
  icon: 'clock' | 'shorts';
  title: string;
  text: string;
  button: string;
  onPress: () => void;
}) {
  return (
    <PastelCard tone={tone} style={styles.limitCard}>
      <View style={styles.limitRow}>
        <IconBadge icon={icon} color={pastels[tone].ink} />
        <View style={styles.limitText}>
          <Text style={styles.limitTitle}>{title}</Text>
          <Text style={styles.limitCaption}>{text}</Text>
        </View>
      </View>
      <PrimaryButton
        testID="change-limit"
        title={button}
        onPress={onPress}
        style={styles.limitButton}
      />
    </PastelCard>
  );
}

const styles = StyleSheet.create({
  loader: {
    marginVertical: spacing.xxl,
  },
  emptyText: {
    ...typography.body,
    marginBottom: spacing.md,
  },
  titleRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...typography.title,
  },
  sections: {
    flexDirection: 'row',
    marginTop: spacing.md,
    padding: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
  },
  section: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  sectionSelected: {
    backgroundColor: colors.primary,
  },
  sectionText: {
    ...typography.label,
    fontSize: 15,
    color: colors.textSecondary,
  },
  sectionTextSelected: {
    color: colors.textOnPrimary,
  },
  bigRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  bigNumber: {
    ...typography.display,
    fontSize: 36,
    lineHeight: 44,
    flexShrink: 1,
  },
  bigCaption: {
    ...typography.body,
    fontSize: 15,
    marginLeft: spacing.sm,
  },
  facts: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  fact: {
    flex: 1,
  },
  factLabel: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 18,
  },
  factValue: {
    ...typography.label,
    fontSize: 17,
  },
  notMeasured: {
    ...typography.body,
    color: colors.textPrimary,
    marginTop: spacing.lg,
  },
  apps: {
    marginBottom: spacing.md,
  },
  heading: {
    ...typography.heading,
    marginBottom: spacing.sm,
  },
  noApps: {
    ...typography.body,
    fontSize: 15,
  },
  app: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.peachLight,
  },
  appLetter: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appLetterText: {
    fontFamily: fonts.extraBold,
    fontSize: 17,
    lineHeight: 22,
  },
  appBody: {
    flex: 1,
    marginHorizontal: 12,
  },
  appName: {
    ...typography.label,
    fontSize: 15,
  },
  appTrack: {
    height: 6,
    borderRadius: 3,
    marginTop: spacing.xs,
    backgroundColor: colors.peachDark,
    overflow: 'hidden',
  },
  appBar: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  appTime: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  limitCard: {
    padding: 18,
  },
  limitRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  limitText: {
    flex: 1,
    marginLeft: 14,
  },
  limitTitle: {
    ...typography.label,
    fontSize: 17,
  },
  limitCaption: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
    marginTop: 2,
  },
  limitButton: {
    height: 50,
    marginTop: spacing.md,
  },
});
