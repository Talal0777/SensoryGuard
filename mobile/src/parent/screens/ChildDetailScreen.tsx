import React, { useEffect, useState } from 'react';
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
import { useAuth } from '../../auth/AuthProvider';
import {
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
} from '../../shared/components';
import { ScreenHeader } from '../../shared/components/ScreenHeader';
import { useNow } from '../../shared/hooks/useNow';
import {
  removeChild,
  renameChild,
  subscribeToChild,
  unlinkChild,
  updateChildControls,
} from '../../pairing/familyRepository';
import type { ChildRecord } from '../../pairing/types';
import { useDayHistory } from '../../reports/useDayHistory';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';
import { describePresence } from '../components/ChildCard';
import { RenameChildModal } from '../components/RenameChildModal';
import { ScreenTimeChart, WeekChart } from '../components/WeekChart';
import { formatDuration, formatLimit } from '../../reports/formatDuration';
import { getChildAlerts } from '../childAlerts';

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

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function onOff(value: boolean | null): string {
  if (value === null) {
    return 'Not reported yet';
  }
  return value ? 'On' : 'Off';
}

/** Everything about one child: status, history, controls and actions. */
export function ChildDetailScreen({
  navigation,
  route,
}: RootScreenProps<'ChildDetail'>) {
  const { childId } = route.params;
  const { profile } = useAuth();
  const parentUid = profile?.uid;
  const nowMs = useNow(15 * 1000);

  const [child, setChild] = useState<ChildRecord | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!parentUid) {
      return;
    }
    return subscribeToChild(
      parentUid,
      childId,
      record => {
        setChild(record);
        setLoadError(false);
      },
      () => setLoadError(true),
    );
  }, [parentUid, childId]);

  // The child was removed (here or on another phone): leave the screen.
  useEffect(() => {
    if (child === null && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [child, navigation]);

  const history = useDayHistory(parentUid, childId, nowMs);

  if (child === undefined || child === null) {
    return (
      <ScreenContainer>
        <ScreenHeader onBack={navigation.goBack} />
        <View style={styles.center} testID="child-detail-loading">
          {loadError ? (
            <Text style={styles.body}>
              {`Couldn't load this child. ${NETWORK_HELP}`}
            </Text>
          ) : (
            <ActivityIndicator color={colors.primary} size="large" />
          )}
        </View>
      </ScreenContainer>
    );
  }

  const linked = child.status === 'connected';
  const { pill, detail } = describePresence(child, nowMs);
  const alerts = getChildAlerts(child, nowMs);
  const today = history[history.length - 1];
  const limitOptions = withCurrent(DAILY_LIMIT_OPTIONS, child.dailyLimit);
  const screenLimitOptions = withCurrent(
    SCREEN_TIME_LIMIT_OPTIONS,
    child.screenTimeLimit,
  );
  const screenLimitMs = child.screenTimeLimit * 60000;
  const maxAppMs = Math.max(1, ...today.topApps.map(app => app.ms));

  const saveControls = async (
    controls: Parameters<typeof updateChildControls>[2],
  ) => {
    if (!parentUid) {
      return;
    }
    try {
      await updateChildControls(parentUid, child.id, controls);
    } catch {
      Alert.alert("Couldn't save the change", NETWORK_HELP);
    }
  };

  const runAction = async (
    action: () => Promise<void>,
    failTitle: string,
    afterSuccess?: () => void,
  ) => {
    setBusy(true);
    try {
      await action();
      afterSuccess?.();
    } catch {
      Alert.alert(failTitle, NETWORK_HELP);
    } finally {
      setBusy(false);
    }
  };

  const confirmUnlink = () => {
    Alert.alert(
      `Unlink ${child.name}'s phone?`,
      'SensoryGuard will stop protecting that phone. You can link a phone again with a new code.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unlink',
          style: 'destructive',
          onPress: () =>
            runAction(
              () => unlinkChild(parentUid!, child),
              "Couldn't unlink the phone",
            ),
        },
      ],
    );
  };

  const confirmRemove = () => {
    Alert.alert(
      `Remove ${child.name}?`,
      `${child.name}'s history will be deleted and their phone will be unlinked. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            runAction(
              () => removeChild(parentUid!, child),
              "Couldn't remove the child",
            ),
        },
      ],
    );
  };

  const showCode = () =>
    navigation.navigate('AddChild', {
      childId: child.id,
      childName: child.name,
    });

  const initial = child.name.trim().charAt(0).toUpperCase() || '?';

  return (
    <ScreenContainer padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        testID="child-detail"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={navigation.goBack} />

        <View style={styles.summary}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.summaryText}>
            <Text style={styles.name} numberOfLines={1} testID="detail-name">
              {child.name}
            </Text>
            {pill}
            {detail ? <Text style={styles.caption}>{detail}</Text> : null}
          </View>
        </View>

        {alerts.map(alert => (
          <View
            key={alert.key}
            style={[
              styles.alert,
              alert.tone === 'danger'
                ? styles.alertDanger
                : styles.alertWarning,
            ]}
            testID={`detail-alert-${alert.key}`}
          >
            <Text
              style={[
                styles.alertTitle,
                alert.tone === 'danger'
                  ? styles.dangerText
                  : styles.warningText,
              ]}
            >
              {alert.title}
            </Text>
            <Text style={styles.alertText}>{alert.text}</Text>
          </View>
        ))}

        {!linked ? (
          <View style={styles.card} testID="detail-waiting">
            <Text style={styles.cardTitle}>Link a phone</Text>
            <Text style={styles.body}>
              {`Show the link code and scan it with ${child.name}'s phone to start protecting it.`}
            </Text>
            <PrimaryButton
              testID="detail-show-code"
              title="Show link code"
              onPress={showCode}
              style={styles.cardButton}
            />
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Today</Text>
              <View style={styles.stats}>
                <View style={styles.stat}>
                  <Text style={styles.statNumber} testID="detail-seen-today">
                    {today.seen}
                  </Text>
                  <Text style={styles.statLabel}>Shorts watched</Text>
                </View>
                <View style={styles.stat}>
                  <Text style={styles.statNumber} testID="detail-hidden-today">
                    {today.hidden}
                  </Text>
                  <Text style={styles.statLabel}>Hidden</Text>
                </View>
              </View>
              {child.dailyLimit > 0 ? (
                <Text style={styles.caption} testID="detail-limit-progress">
                  {today.seen >= child.dailyLimit
                    ? `Daily limit of ${child.dailyLimit} reached. Shorts are covered until tomorrow.`
                    : `${child.dailyLimit - today.seen} of ${
                        child.dailyLimit
                      } Shorts left today.`}
                </Text>
              ) : null}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Shorts, last 7 days</Text>
              <WeekChart days={history} />
            </View>

            <View style={styles.card} testID="detail-screen-time">
              <Text style={styles.cardTitle}>Screen time</Text>
              {child.usageAccessOn === false ? (
                <Text style={styles.body}>
                  {`Screen time is not measured yet. Turn on "Allow screen time" in the SensoryGuard app on ${child.name}'s phone.`}
                </Text>
              ) : (
                <>
                  <Text style={styles.bigNumber} testID="detail-screen-today">
                    {formatDuration(today.screenTimeMs)}
                  </Text>
                  <Text style={styles.caption} testID="detail-screen-limit">
                    {child.screenTimeLimit > 0
                      ? today.screenTimeMs >= screenLimitMs
                        ? `Daily limit of ${formatLimit(
                            child.screenTimeLimit,
                          )} reached. Apps are covered until midnight, except calls and messages.`
                        : `${formatDuration(
                            screenLimitMs - today.screenTimeMs,
                          )} left of ${formatLimit(
                            child.screenTimeLimit,
                          )} today.`
                      : 'No daily limit.'}
                  </Text>

                  {today.topApps.length > 0 ? (
                    <View style={styles.apps} testID="detail-top-apps">
                      {today.topApps.slice(0, 5).map(app => (
                        <View
                          key={app.packageName}
                          style={styles.appRow}
                          testID={`app-${app.packageName}`}
                        >
                          <View style={styles.appText}>
                            <Text style={styles.appName} numberOfLines={1}>
                              {app.name}
                            </Text>
                            <View style={styles.appTrack}>
                              <View
                                style={[
                                  styles.appBar,
                                  { width: `${(app.ms / maxAppMs) * 100}%` },
                                ]}
                              />
                            </View>
                          </View>
                          <Text style={styles.appTime}>
                            {formatDuration(app.ms)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={styles.divider} />
                  <ScreenTimeChart days={history} />
                </>
              )}
            </View>

            <View style={styles.card} testID="detail-controls">
              <Text style={styles.cardTitle}>Controls</Text>

              <Text style={styles.label}>Daily screen time limit</Text>
              <Text style={styles.caption}>
                When it is used up, apps are covered until midnight. Calls,
                messages and Settings always stay open.
              </Text>
              <View style={styles.chips}>
                {screenLimitOptions.map(option => {
                  const selected = option === child.screenTimeLimit;
                  return (
                    <Pressable
                      key={option}
                      testID={`screen-limit-${option}`}
                      onPress={() =>
                        selected
                          ? undefined
                          : saveControls({ screenTimeLimit: option })
                      }
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      style={[styles.chip, selected && styles.chipSelected]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {formatLimit(option)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.divider} />

              <Text style={styles.label}>Daily Shorts limit</Text>
              <Text style={styles.caption}>
                When the limit is reached, every Short is covered until
                midnight.
              </Text>
              <View style={styles.chips}>
                {limitOptions.map(option => {
                  const selected = option === child.dailyLimit;
                  return (
                    <Pressable
                      key={option}
                      testID={`limit-${option}`}
                      onPress={() =>
                        selected
                          ? undefined
                          : saveControls({ dailyLimit: option })
                      }
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      style={[styles.chip, selected && styles.chipSelected]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {option === 0 ? 'No limit' : String(option)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.divider} />

              <View style={styles.switchRow}>
                <View style={styles.switchText}>
                  <Text style={styles.label}>Demo mode</Text>
                  <Text style={styles.caption}>
                    Covers every Short, to show how SensoryGuard protects the
                    phone.
                  </Text>
                </View>
                <Switch
                  testID="demo-mode-switch"
                  value={child.demoMode}
                  onValueChange={value => saveControls({ demoMode: value })}
                  trackColor={{ true: colors.primary, false: colors.border }}
                  thumbColor={colors.white}
                />
              </View>
              <Text style={[styles.caption, styles.controlsNote]}>
                Changes reach the phone within 5 minutes, or straight away when
                it opens YouTube Shorts.
              </Text>
            </View>

            <View style={styles.card} testID="detail-phone">
              <Text style={styles.cardTitle}>Phone</Text>
              <InfoRow label="Model" value={child.deviceModel ?? 'Unknown'} />
              {child.pairedAtMs ? (
                <InfoRow
                  label="Linked on"
                  value={formatDate(child.pairedAtMs)}
                />
              ) : null}
              <InfoRow
                label="Protection"
                value={onOff(child.protectionOn)}
                testID="detail-protection"
              />
              <InfoRow
                label="Screen time"
                value={onOff(child.usageAccessOn)}
                testID="detail-usage-access"
              />
              <InfoRow
                label="Uninstall protection"
                value={onOff(child.uninstallProtectionOn)}
                testID="detail-uninstall-protection"
              />
            </View>
          </>
        )}

        <View style={styles.actions}>
          <SecondaryButton
            testID="detail-rename"
            title="Rename"
            onPress={() => setRenaming(true)}
            disabled={busy}
          />
          {linked ? (
            <SecondaryButton
              testID="detail-unlink"
              title="Unlink phone"
              tone="danger"
              onPress={confirmUnlink}
              disabled={busy}
              style={styles.actionGap}
            />
          ) : null}
          <SecondaryButton
            testID="detail-remove"
            title="Remove child"
            tone="danger"
            onPress={confirmRemove}
            disabled={busy}
            style={styles.actionGap}
          />
        </View>
      </ScrollView>

      <RenameChildModal
        visible={renaming}
        currentName={child.name}
        onCancel={() => setRenaming(false)}
        onSave={async name => {
          await renameChild(parentUid!, child.id, name);
          setRenaming(false);
        }}
      />
    </ScreenContainer>
  );
}

function InfoRow({
  label,
  value,
  testID,
}: {
  label: string;
  value: string;
  testID?: string;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.primary,
  },
  summaryText: {
    flex: 1,
  },
  name: {
    ...typography.title,
    fontSize: 24,
    lineHeight: 30,
    marginBottom: spacing.xs,
  },
  alert: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.sm,
  },
  alertDanger: {
    backgroundColor: colors.dangerLight,
    borderColor: colors.dangerBorder,
  },
  alertWarning: {
    backgroundColor: colors.warningLight,
    borderColor: colors.warningBorder,
  },
  alertTitle: {
    ...typography.label,
  },
  dangerText: {
    color: colors.danger,
  },
  warningText: {
    color: colors.warning,
  },
  alertText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  card: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  cardTitle: {
    ...typography.label,
    fontSize: 17,
    fontWeight: '600',
    marginBottom: spacing.md,
  },
  cardButton: {
    marginTop: spacing.md,
  },
  body: {
    ...typography.body,
    fontSize: 15,
  },
  label: {
    ...typography.label,
  },
  caption: {
    ...typography.caption,
    marginTop: spacing.xs,
  },
  stats: {
    flexDirection: 'row',
    gap: spacing.sm,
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
  bigNumber: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: colors.primary,
  },
  apps: {
    marginTop: spacing.md,
    gap: spacing.sm + 2,
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  appText: {
    flex: 1,
    marginRight: spacing.md,
  },
  appName: {
    ...typography.label,
    fontSize: 15,
  },
  appTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surface,
    marginTop: spacing.xs,
    overflow: 'hidden',
  },
  appBar: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  appTime: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm + 4,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  chipText: {
    ...typography.label,
    fontSize: 15,
    color: colors.textSecondary,
  },
  chipTextSelected: {
    color: colors.white,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchText: {
    flex: 1,
    marginRight: spacing.md,
  },
  controlsNote: {
    marginTop: spacing.md,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surface,
  },
  infoLabel: {
    ...typography.body,
    fontSize: 15,
  },
  infoValue: {
    ...typography.label,
    fontSize: 15,
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: spacing.md,
  },
  actions: {
    marginTop: spacing.xl,
  },
  actionGap: {
    marginTop: spacing.sm,
  },
});
