import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  PrimaryButton,
  SecondaryButton,
  TextLink,
} from '../../shared/components';
import { StatusPill } from '../../shared/components/StatusPill';
import { useProtectionStatus } from '../../protection/useProtectionStatus';
import { protectionActions } from '../../protection/protectionActions';
import type { ConsentStep } from '../../protection/disclosures';
import type { ProtectionStatus } from '../../native/NativeProtection';
import { formatDuration, formatLimit } from '../../reports/formatDuration';
import { colors, radius, spacing, typography } from '../../theme';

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
    <View style={styles.card} testID="protection-setup">
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Finish setting up</Text>
        <StatusPill tone="warning" label={`${doneCount} of 3 done`} />
      </View>
      <Text style={styles.text}>
        Ask your parent to help you with these steps.
      </Text>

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

      <TextLink
        testID="restricted-help-link"
        title={showHelp ? 'Hide help' : 'A switch is greyed out?'}
        onPress={() => setShowHelp(value => !value)}
      />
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
    <View style={styles.step} testID={testID}>
      <View style={[styles.badge, done && styles.badgeDone]}>
        <Text style={[styles.badgeText, done && styles.badgeTextDone]}>
          {done ? '✓' : String(number)}
        </Text>
      </View>
      <View style={styles.stepBody}>
        <Text style={[styles.stepTitle, done && styles.stepTitleDone]}>
          {title}
        </Text>
        {done ? (
          <Text style={styles.caption} testID={`${testID}-done`}>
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
        <View style={styles.stat}>
          <Text style={styles.statNumber} testID="seen-today">
            {status.seenToday}
          </Text>
          <Text style={styles.statLabel}>Shorts today</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statNumber} testID="hidden-today">
            {status.hiddenToday}
          </Text>
          <Text style={styles.statLabel}>Hidden</Text>
        </View>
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
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  cardTitle: {
    ...typography.label,
    fontSize: 17,
  },
  text: {
    ...typography.body,
    fontSize: 15,
  },
  step: {
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm + 4,
  },
  badgeDone: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  badgeText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  badgeTextDone: {
    color: colors.white,
  },
  stepBody: {
    flex: 1,
  },
  stepTitle: {
    ...typography.label,
    marginTop: 3,
  },
  stepTitleDone: {
    color: colors.textSecondary,
  },
  caption: {
    ...typography.caption,
    marginTop: 2,
  },
  button: {
    marginTop: spacing.sm + 4,
  },
  help: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  helpText: {
    ...typography.body,
    fontSize: 14,
    marginBottom: spacing.xs,
  },
  stats: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  stat: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.primary,
  },
  statLabel: {
    ...typography.caption,
    marginTop: 2,
  },
  note: {
    ...typography.caption,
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
