import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import {
  PrimaryButton,
  SecondaryButton,
  TextLink,
} from '../../shared/components';
import { StatusPill } from '../../shared/components/StatusPill';
import { useProtectionStatus } from '../../protection/useProtectionStatus';
import {
  protectionActions,
  TEST_OVERLAY_DELAY_MS,
} from '../../protection/protectionActions';
import { colors, radius, spacing, typography } from '../../theme';

function formatTime(ms: number): string {
  const date = new Date(ms);
  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Child-mode setup: turn on SensoryGuard's accessibility service, then see
 * that Shorts are being detected. Test mode demonstrates the black cover.
 */
export function ProtectionSetup() {
  const { available, status, refresh } = useProtectionStatus();
  const [showHelp, setShowHelp] = useState(false);
  const [testQueued, setTestQueued] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const testTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (testTimer.current) {
        clearTimeout(testTimer.current);
      }
    },
    [],
  );

  if (!available) {
    return (
      <View style={styles.card} testID="protection-unavailable">
        <Text style={styles.cardTitle}>Protection</Text>
        <Text style={styles.text}>
          Protection works on Android phones only.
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

  // ---------------------------------------------- step 1: accessibility off
  if (!status.accessibilityEnabled) {
    return (
      <View style={styles.card} testID="protection-setup">
        <View style={styles.row}>
          <Text style={styles.cardTitle}>Turn on protection</Text>
          <StatusPill tone="warning" label="Off" />
        </View>
        <Text style={styles.text}>
          SensoryGuard needs Android's Accessibility permission to notice
          YouTube Shorts and cover harmful ones.
        </Text>
        <Text style={styles.step}>1. Tap the button below.</Text>
        <Text style={styles.step}>
          2. Open "Downloaded apps" (or "Installed apps") and tap SensoryGuard
          protection.
        </Text>
        <Text style={styles.step}>3. Switch it on and tap Allow.</Text>

        <PrimaryButton
          testID="open-accessibility-button"
          title="Open Accessibility settings"
          onPress={protectionActions.openAccessibilitySettings}
          style={styles.button}
        />

        <TextLink
          testID="restricted-help-link"
          title={showHelp ? 'Hide help' : 'The switch is greyed out?'}
          onPress={() => setShowHelp(value => !value)}
        />
        {showHelp ? (
          <View style={styles.help} testID="restricted-help">
            <Text style={styles.helpText}>
              Android blocks this setting for apps installed from an APK file.
              To allow it:
            </Text>
            <Text style={styles.helpText}>
              1. Tap "Open App info" below.{'\n'}
              2. Tap ⋮ (top right) → "Allow restricted settings" and confirm.
              {'\n'}
              3. Come back and switch on SensoryGuard protection.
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

  // --------------------------------------------------- protection running
  const toggleTestMode = (enabled: boolean) => {
    protectionActions.setTestMode(enabled);
    refresh();
  };

  const queueTestOverlay = () => {
    if (testQueued) {
      return;
    }
    protectionActions.showTestOverlay();
    setTestQueued(true);
    testTimer.current = setTimeout(
      () => setTestQueued(false),
      TEST_OVERLAY_DELAY_MS,
    );
  };

  return (
    <View style={styles.card} testID="protection-on">
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Protection</Text>
        <StatusPill tone="success" label="On" />
      </View>
      <Text style={styles.text}>
        SensoryGuard is watching for YouTube Shorts on this phone.
      </Text>

      <View style={styles.stat}>
        <Text style={styles.statNumber} testID="shorts-detected">
          {status.shortsDetected}
        </Text>
        <Text style={styles.statLabel}>
          {status.shortsDetected === 1 ? 'Short detected' : 'Shorts detected'}
          {status.lastShortAtMs > 0
            ? ` · last at ${formatTime(status.lastShortAtMs)}`
            : ''}
        </Text>
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={styles.label}>Test mode</Text>
          <Text style={styles.caption}>
            Cover every Short. For trying out the cover before the AI is ready.
          </Text>
        </View>
        <Switch
          testID="test-mode-switch"
          value={status.testMode}
          onValueChange={toggleTestMode}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors.white}
        />
      </View>

      <SecondaryButton
        testID="test-overlay-button"
        title={
          testQueued
            ? 'Open YouTube Shorts now…'
            : `Show test cover in ${TEST_OVERLAY_DELAY_MS / 1000} seconds`
        }
        onPress={queueTestOverlay}
        style={styles.button}
      />
      <TextLink
        testID="reset-counter-link"
        title="Reset counter"
        onPress={() => {
          protectionActions.resetCounter();
          refresh();
        }}
      />
      <TextLink
        testID="details-link"
        title={showDetails ? 'Hide details' : 'Details'}
        onPress={() => setShowDetails(value => !value)}
      />
      {showDetails ? (
        <Text style={styles.details} testID="protection-details">
          {status.debugInfo || 'Nothing seen in YouTube yet.'}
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
    ...typography.body,
    fontSize: 15,
    marginTop: spacing.xs,
  },
  button: {
    marginTop: spacing.md,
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
  stat: {
    marginTop: spacing.md,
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  switchText: {
    flex: 1,
    marginRight: spacing.md,
  },
  label: {
    ...typography.label,
  },
  caption: {
    ...typography.caption,
    marginTop: 2,
  },
  details: {
    ...typography.caption,
    marginTop: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
});
