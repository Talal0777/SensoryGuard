import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ChildModeStatus } from '../../native/NativeProtection';
import type { ConsentStep } from '../../protection/disclosures';
import { RestrictedSettingsHelp } from '../../protection/components/RestrictedSettingsHelp';
import { SetupStep } from '../../protection/components/SetupStep';
import {
  Icon,
  PrimaryButton,
  SecondaryButton,
  SmoothBar,
  StatusPill,
} from '../../shared/components';
import { colors, spacing, typography } from '../../theme';
import { allowNotification } from '../allowNotification';
import { InfoCard } from './InfoCard';
import { ShortcutNote } from './ShortcutNote';

type Props = {
  status: ChildModeStatus;
  /** False also if the parent never saw the code (see unseenCode). */
  codeReady: boolean;
  onSetPin: () => void;
  onMakeCode: () => void;
  /** Explains the step and asks for consent, before Android settings open. */
  onStartStep: (step: ConsentStep) => void;
  onContinue: () => void;
};

/** True if nothing is missing for a start. */
export function isPhoneReady(
  status: ChildModeStatus,
  codeReady: boolean,
): boolean {
  return (
    status.pinSet &&
    codeReady &&
    status.accessibilityEnabled &&
    status.usageAccessEnabled
  );
}

/** "Get this phone ready": only the missing steps have a button. */
export function PhoneSetup({
  status,
  codeReady,
  onSetPin,
  onMakeCode,
  onStartStep,
  onContinue,
}: Props) {
  const pinDone = status.pinSet && codeReady;
  const done =
    Number(pinDone) +
    Number(status.accessibilityEnabled) +
    Number(status.usageAccessEnabled);

  return (
    <View testID="phone-setup" style={styles.setup}>
      <View style={styles.row}>
        <Text style={styles.title}>Finish setting up</Text>
        <StatusPill
          tone={done === 3 ? 'success' : 'warning'}
          label={`${done} of 3 done`}
        />
      </View>
      <View style={styles.track}>
        <SmoothBar percent={(done / 3) * 100} style={styles.fill} />
      </View>

      <SetupStep
        number={1}
        title="PIN and recovery code"
        text="You need the PIN to take your phone back, and the code if you forget the PIN."
        done={pinDone}
        testID="setup-pin"
      >
        <PrimaryButton
          testID="setup-pin-button"
          title={status.pinSet ? 'Make a recovery code' : 'Set a PIN'}
          onPress={status.pinSet ? onMakeCode : onSetPin}
          style={styles.button}
        />
      </SetupStep>

      <SetupStep
        number={2}
        title="Turn on protection"
        text={
          'Counts and covers YouTube Shorts, and covers apps you did not allow. In Accessibility, open "Downloaded apps" (or "Installed apps"), tap SensoryGuard protection, switch it on and tap Allow.'
        }
        done={status.accessibilityEnabled}
        testID="setup-protection"
      >
        <PrimaryButton
          testID="setup-protection-button"
          title="Open Accessibility settings"
          onPress={() => onStartStep('parent-protection')}
          style={styles.button}
        />
      </SetupStep>

      <SetupStep
        number={3}
        title="Allow screen time"
        text={
          'Measures how long your child uses this phone. In "Usage access", tap SensoryGuard and switch on "Permit usage access".'
        }
        done={status.usageAccessEnabled}
        testID="setup-usage"
      >
        <PrimaryButton
          testID="setup-usage-button"
          title="Open Usage access settings"
          onPress={() => onStartStep('parent-usage')}
          style={styles.button}
        />
      </SetupStep>

      {status.accessibilityEnabled ? (
        <View style={styles.shortcut}>
          <ShortcutNote shortcut={status.accessibilityShortcut} />
        </View>
      ) : null}
      {status.notificationAllowed ? null : (
        <View style={styles.shortcut}>
          <InfoCard
            tone="lavender"
            icon="bell"
            title="Show a notification (optional)"
            text="While Child mode is on, a quiet notification reminds you of it and says which child it counts for. Child mode also works without it."
            testID="setup-notification"
          >
            <SecondaryButton
              testID="setup-notification-button"
              title="Allow notification"
              onPress={() => allowNotification().catch(() => undefined)}
              style={styles.button}
            />
          </InfoCard>
        </View>
      )}
      {status.accessibilityEnabled && status.usageAccessEnabled ? null : (
        <RestrictedSettingsHelp note="If Advanced Protection is on for this phone, Android may not allow SensoryGuard in Accessibility. Child mode cannot work then." />
      )}

      <View style={styles.footer}>
        <Icon name="lock" size={20} />
        <Text style={styles.footerText}>
          When Child mode is off, SensoryGuard does not check, count or cover
          anything on your phone.
        </Text>
      </View>
      <View style={styles.spacer} />
      {done === 3 ? (
        <PrimaryButton
          testID="setup-continue"
          title="Continue"
          onPress={onContinue}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  setup: {
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  title: {
    ...typography.heading,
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
  button: {
    marginTop: 12,
  },
  shortcut: {
    marginTop: 12,
  },
  footer: {
    flexDirection: 'row',
    marginTop: spacing.lg,
  },
  footerText: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    flex: 1,
    marginLeft: 12,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
});
