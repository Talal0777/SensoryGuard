import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import type { RootScreenProps } from '../../navigation/types';
import type { ChildControls } from '../../family/types';
import { formatLimit } from '../../reports/formatDuration';
import {
  IconBadge,
  PastelCard,
  ScreenContainer,
  ScreenHeader,
  type IconName,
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
import { useChild, useFamily, useFamilyStore } from '../FamilyProvider';

/** Choices for the daily Shorts limit (0 = no limit). */
export const DAILY_LIMIT_OPTIONS = [0, 15, 30, 60, 120];

/** Choices for the daily screen time limit in minutes (0 = no limit). */
export const SCREEN_TIME_LIMIT_OPTIONS = [0, 60, 120, 180, 240];

/** The standard choices, plus the current value if it is a custom one. */
function withCurrent(options: number[], current: number): number[] {
  return options.includes(current)
    ? options
    : [...options, current].sort((a, b) => a - b);
}

const NETWORK_HELP = 'Check your internet connection and try again.';

/** The parent's controls for one child: two daily limits and demo mode. */
export function LimitsScreen({ navigation, route }: RootScreenProps<'Limits'>) {
  const { childId } = route.params;
  const { error } = useFamily();
  const family = useFamilyStore();
  const child = useChild(childId);

  // The child was removed (here or on another phone): leave the screen.
  useEffect(() => {
    if (child === null && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [child, navigation]);

  if (!child) {
    return (
      <ScreenContainer>
        <ScreenHeader onBack={navigation.goBack} title="Limits" />
        <View style={styles.center}>
          {error ? (
            <Text style={styles.error}>
              {`Couldn't load this child. ${NETWORK_HELP}`}
            </Text>
          ) : (
            <ActivityIndicator color={colors.primary} size="large" />
          )}
        </View>
      </ScreenContainer>
    );
  }

  const save = async (controls: Partial<ChildControls>) => {
    try {
      await family.updateChild(child.id, controls);
    } catch {
      Alert.alert("Couldn't save the change", NETWORK_HELP);
    }
  };

  return (
    <ScreenContainer padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        testID="limits"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          onBack={navigation.goBack}
          title={`${child.name}'s limits`}
        />

        <LimitCard
          tone="orange"
          icon="clock"
          title="Screen time"
          value={formatLimit(child.screenTimeLimit)}
          text="When it is used up, apps are covered until midnight. Calls, messages and Settings always stay open."
          options={withCurrent(
            SCREEN_TIME_LIMIT_OPTIONS,
            child.screenTimeLimit,
          )}
          selected={child.screenTimeLimit}
          format={formatLimit}
          onSelect={screenTimeLimit => save({ screenTimeLimit })}
          testID="screen-limit"
        />

        <LimitCard
          tone="pink"
          icon="shorts"
          title="Shorts"
          value={
            child.dailyLimit === 0 ? 'No limit' : `${child.dailyLimit} a day`
          }
          text="When the limit is reached, every Short is covered until midnight."
          options={withCurrent(DAILY_LIMIT_OPTIONS, child.dailyLimit)}
          selected={child.dailyLimit}
          format={option => (option === 0 ? 'No limit' : String(option))}
          onSelect={dailyLimit => save({ dailyLimit })}
          testID="limit"
        />

        <PastelCard tone="lavender" style={styles.demo}>
          <IconBadge icon="star" />
          <View style={styles.demoText}>
            <Text style={styles.cardTitle}>Demo mode</Text>
            <Text style={styles.cardText}>
              Covers every Short, to show how SensoryGuard protects the phone.
            </Text>
          </View>
          <Switch
            testID="demo-mode-switch"
            accessibilityLabel="Demo mode"
            value={child.demoMode}
            onValueChange={demoMode => save({ demoMode })}
            trackColor={{ true: colors.primary, false: colors.textMuted }}
            thumbColor={colors.white}
          />
        </PastelCard>

        <Text style={styles.note}>
          Changes reach the phone within a minute. The limits count all phones
          together, also yours in Child mode.
        </Text>
      </ScrollView>
    </ScreenContainer>
  );
}

type LimitCardProps = {
  tone: PastelName;
  icon: IconName;
  title: string;
  /** The current limit, e.g. "2 h". */
  value: string;
  text: string;
  options: number[];
  selected: number;
  format: (option: number) => string;
  onSelect: (option: number) => void;
  testID: string;
};

function LimitCard({
  tone,
  icon,
  title,
  value,
  text,
  options,
  selected,
  format,
  onSelect,
  testID,
}: LimitCardProps) {
  const { ink } = pastels[tone];
  return (
    <PastelCard tone={tone} style={styles.card}>
      <View style={styles.cardHeader}>
        <IconBadge icon={icon} color={ink} />
        <Text style={[styles.cardTitle, styles.cardTitleInRow]}>{title}</Text>
        <Text style={[styles.cardValue, { color: ink }]}>{value}</Text>
      </View>
      <Text style={styles.cardText}>{text}</Text>
      <View
        style={styles.chips}
        accessibilityRole="radiogroup"
        accessibilityLabel={`${title} limit`}
      >
        {options.map(option => {
          const isSelected = option === selected;
          return (
            <Pressable
              key={option}
              testID={`${testID}-${option}`}
              onPress={() => {
                if (!isSelected) {
                  onSelect(option);
                }
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [
                styles.chip,
                isSelected && styles.chipSelected,
                pressed && styles.chipPressed,
              ]}
            >
              <Text
                style={[styles.chipText, isSelected && styles.chipTextSelected]}
                numberOfLines={1}
              >
                {format(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </PastelCard>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.md,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    ...typography.body,
    textAlign: 'center',
  },
  card: {
    marginBottom: 14,
    padding: 18,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardTitle: {
    ...typography.heading,
    fontSize: 18,
    lineHeight: 24,
  },
  cardTitleInRow: {
    flex: 1,
    marginHorizontal: 12,
  },
  cardValue: {
    fontFamily: fonts.extraBold,
    fontSize: 18,
    lineHeight: 24,
  },
  cardText: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  chip: {
    flexGrow: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: radius.md,
    backgroundColor: colors.white,
  },
  chipSelected: {
    backgroundColor: colors.primary,
  },
  chipPressed: {
    opacity: 0.8,
  },
  chipText: {
    ...typography.label,
    fontSize: 15,
  },
  chipTextSelected: {
    color: colors.textOnPrimary,
  },
  demo: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
  },
  demoText: {
    flex: 1,
    marginHorizontal: 12,
  },
  note: {
    ...typography.caption,
    fontSize: 14,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
