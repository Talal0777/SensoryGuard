import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Icon,
  PastelCard,
  PrimaryButton,
  SecondaryButton,
  SmoothBar,
  StatusPill,
  TextLink,
} from '../../shared/components';
import { useProtectionStatus } from '../../protection/useProtectionStatus';
import { protectionActions } from '../../protection/protectionActions';
import type { ConsentStep } from '../../protection/disclosures';
import type { ProtectionStatus } from '../../native/NativeProtection';
import { formatDuration, formatLimit } from '../../reports/formatDuration';
import {
  colors,
  fonts,
  radius,
  shadows,
  spacing,
  typography,
} from '../../theme';

type Props = {
  /** Explains the step and asks for consent, before Android settings open. */
  onStartStep: (step: ConsentStep) => void;
};

/**
 * Child mode: guides the three setup steps (protection, screen time and
 * uninstall protection), then shows today's numbers and the parent's controls.
 */
export function ProtectionSetup({ onStartStep }: Props) {
  const { available, status } = useProtectionStatus();

  if (!available) {
    return (
      <View style={styles.card} testID="protection-unavailable">
        <Text style={styles.cardTitle}>Protection</Text>
        <Text style={styles.text}>
          Protection is available on Android phones.
        </Text>
      </View>
    );
  }

  if (!status) {
    return (
      <View style={styles.card} testID="protection-loading">
        <Text style={styles.cardTitle}>Protection</Text>
        <Text style={styles.text}>Checking this phone…</Text>
      </View>
    );
  }

  const setupDone =
    status.accessibilityEnabled &&
    status.usageAccessEnabled &&
    status.uninstallProtectionEnabled;

  return (
    <>
      {setupDone ? null : (
        <SetupSteps status={status} onStartStep={onStartStep} />
      )}
      {status.accessibilityEnabled ? <TodayCard status={status} /> : null}
      {__DEV__ && status.debugInfo ? (
        <Text style={styles.debug} testID="protection-debug">
          {status.debugInfo}
        </Text>
      ) : null}
    </>
  );
}

/** "Finish setting up": one row per step, with a button for the next one. */
function SetupSteps({
  status,
  onStartStep,
}: Props & { status: ProtectionStatus }) {
  const [showHelp, setShowHelp] = useState(false);
  const doneCount =
    Number(status.accessibilityEnabled) +
    Number(status.usageAccessEnabled) +
    Number(status.uninstallProtectionEnabled);

  return (
    <View style={styles.setup} testID="protection-setup">
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Finish setting up</Text>
        <StatusPill tone="warning" label={`${doneCount} of 3 done`} />
      </View>
      <Text style={styles.text}>
        Ask your parent to help you with these steps.
      </Text>
      <View style={styles.track}>
        <SmoothBar percent={(doneCount / 3) * 100} style={styles.fill} />
      </View>

      <SetupStep
        number={1}
        title="Turn on protection"
        text={
          'Lets SensoryGuard notice YouTube Shorts. In Accessibility, open "Downloaded apps" (or "Installed apps"), tap SensoryGuard protection, switch it on and tap Allow.'
        }
        done={status.accessibilityEnabled}
        testID="step-protection"
      >
        <PrimaryButton
          testID="open-accessibility-button"
          title="Open Accessibility settings"
          onPress={() => onStartStep('protection')}
          style={styles.button}
        />
      </SetupStep>

      <SetupStep
        number={2}
        title="Allow screen time"
        text={
          'Lets SensoryGuard measure how long apps are used. In "Usage access", tap SensoryGuard and switch on "Permit usage access".'
        }
        done={status.usageAccessEnabled}
        testID="step-usage"
      >
        <PrimaryButton
          testID="open-usage-access-button"
          title="Open Usage access settings"
          onPress={() => onStartStep('usage')}
          style={styles.button}
        />
      </SetupStep>

      <SetupStep
        number={3}
        title="Turn on uninstall protection"
        text="Stops SensoryGuard from being removed without your parent knowing. It cannot lock or change anything on this phone."
        done={status.uninstallProtectionEnabled}
        testID="step-uninstall"
      >
        <PrimaryButton
          testID="enable-uninstall-button"
          title="Turn on uninstall protection"
          onPress={() => onStartStep('uninstall')}
          disabled={!status.accessibilityEnabled}
          style={styles.button}
        />
      </SetupStep>

      <View style={styles.helpLink}>
        <TextLink
          testID="restricted-help-link"
          title={showHelp ? 'Hide help' : 'A switch is greyed out?'}
          onPress={() => setShowHelp(value => !value)}
        />
      </View>
      {showHelp ? (
        <View style={styles.help} testID="restricted-help">
          <Text style={styles.helpText}>
            Android blocks these settings for apps installed from an APK file.
            To allow them:
          </Text>
          <Text style={styles.helpText}>
            1. Tap "Open App info" below.{'\n'}
            2. Tap ⋮ (top right) → "Allow restricted settings" and confirm.
            {'\n'}
            3. Come back and try again.
          </Text>
          <SecondaryButton
            testID="open-app-settings-button"
            title="Open App info"
            onPress={protectionActions.openAppSettings}
            style={styles.button}
          />
        </View>
      ) : null}
    </View>
  );
}

type StepProps = {
  number: number;
  title: string;
  text: string;
  done: boolean;
  testID: string;
  children: React.ReactNode;
};

function SetupStep({ number, title, text, done, testID, children }: StepProps) {
  return (
    <View style={[styles.step, done && styles.stepDone]} testID={testID}>
      <View style={[styles.badge, done && styles.badgeDone]}>
        {done ? (
          <Icon name="check" size={18} color={colors.white} strokeWidth={3} />
        ) : (
          <Text style={styles.badgeText} maxFontSizeMultiplier={1.2}>
            {number}
          </Text>
        )}
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        {done ? (
          <Text style={styles.doneText} testID={`${testID}-done`}>
            Done
          </Text>
        ) : (
          <>
            <Text style={styles.caption}>{text}</Text>
            {children}
          </>
        )}
      </View>
    </View>
  );
}

/** Protection is running: today's numbers and the parent's controls. */
function TodayCard({ status }: { status: ProtectionStatus }) {
  const limit = status.dailyLimit;
  const left = Math.max(0, limit - status.seenToday);

  return (
    <View style={styles.card} testID="protection-on">
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Protection</Text>
        <StatusPill tone="success" label="On" />
      </View>
      <Text style={styles.text}>
        SensoryGuard is checking YouTube Shorts on this phone.
      </Text>

      <View style={styles.stats}>
        <PastelCard tone="orange" style={styles.stat}>
          <Text style={styles.statNumber} testID="seen-today">
            {status.seenToday}
          </Text>
          <Text style={styles.statLabel}>Shorts today</Text>
        </PastelCard>
        <PastelCard tone="pink" style={styles.stat}>
          <Text style={styles.statNumber} testID="hidden-today">
            {status.hiddenToday}
          </Text>
          <Text style={styles.statLabel}>Hidden</Text>
        </PastelCard>
      </View>

      {limit > 0 ? (
        <Text style={styles.note} testID="daily-limit-note">
          {left > 0
            ? `Daily limit: ${limit} Shorts. ${left} left today.`
            : `Daily limit of ${limit} Shorts reached. You can watch more tomorrow.`}
        </Text>
      ) : null}
      {status.usageAccessEnabled ? (
        <Text style={styles.note} testID="screen-time-note">
          {status.screenTimeLimitMinutes > 0
            ? `Screen time today: ${formatDuration(
                status.screenTimeTodayMs,
              )} of ${formatLimit(status.screenTimeLimitMinutes)}.`
            : `Screen time today: ${formatDuration(status.screenTimeTodayMs)}.`}
        </Text>
      ) : null}
      {status.demoMode ? (
        <Text style={styles.note} testID="demo-mode-note">
          Demo mode is on: every Short is covered.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  setup: {
    marginTop: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  cardTitle: {
    ...typography.heading,
  },
  text: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primaryLight,
    overflow: 'hidden',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  fill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  step: {
    flexDirection: 'row',
    marginTop: 12,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.peachLight,
  },
  stepDone: {
    backgroundColor: colors.successLight,
  },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  badgeDone: {
    backgroundColor: colors.success,
  },
  badgeText: {
    fontFamily: fonts.extraBold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.primary,
  },
  stepBody: {
    flex: 1,
  },
  stepTitle: {
    ...typography.label,
    marginTop: 5,
  },
  doneText: {
    ...typography.caption,
    fontFamily: fonts.semiBold,
    color: colors.success,
  },
  caption: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
  button: {
    marginTop: 12,
  },
  helpLink: {
    alignItems: 'center',
    marginTop: spacing.md,
  },
  help: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  helpText: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: spacing.xs,
  },
  stats: {
    flexDirection: 'row',
    gap: 12,
    marginTop: spacing.md,
  },
  stat: {
    flex: 1,
    borderRadius: radius.lg,
  },
  statNumber: {
    ...typography.title,
  },
  statLabel: {
    ...typography.caption,
    fontFamily: fonts.medium,
    color: colors.textPrimary,
  },
  note: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  debug: {
    ...typography.caption,
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
});
