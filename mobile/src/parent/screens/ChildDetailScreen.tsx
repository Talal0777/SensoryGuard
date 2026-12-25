import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import {
  ChildAvatar,
  HeroScreen,
  ListRow,
  ScreenContainer,
  ScreenHeader,
  StatusPill,
} from '../../shared/components';
import { useNow } from '../../shared/hooks/useNow';
import {
  removeChild,
  renameChild,
  unlinkChild,
} from '../../pairing/familyRepository';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';
import { getChildAlerts } from '../childAlerts';
import { AlertCard } from '../components/AlertCard';
import { LinkPhoneCard } from '../components/LinkPhoneCard';
import { RenameChildModal } from '../components/RenameChildModal';
import { describePresence } from '../describePresence';
import { useChild } from '../useChild';

const NETWORK_HELP = 'Check your internet connection and try again.';

const CIRCLES = [
  { left: -40, top: -50, size: 180 },
  { right: -36, top: 130, size: 104 },
  { right: 70, top: 44, size: 26 },
];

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

/** A child's phone: status, warnings, and rename, unlink or remove. */
export function ChildDetailScreen({
  navigation,
  route,
}: RootScreenProps<'ChildDetail'>) {
  const { childId } = route.params;
  const { profile } = useAuth();
  const parentUid = profile?.uid;
  // Refresh "Online" / "Last seen" labels every 15 seconds.
  const nowMs = useNow(15 * 1000);

  const { child, loadError } = useChild(parentUid, childId);
  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);

  // The child was removed (here or on another phone): leave the screen.
  useEffect(() => {
    if (child === null && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [child, navigation]);

  if (!child) {
    return (
      <ScreenContainer>
        <ScreenHeader onBack={navigation.goBack} />
        <View style={styles.center} testID="child-detail-loading">
          {loadError ? (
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

  const linked = child.status === 'connected';
  const { tone, label, detail } = describePresence(child, nowMs);
  const alerts = getChildAlerts(child, nowMs);

  const runAction = async (action: () => Promise<void>, failTitle: string) => {
    setBusy(true);
    try {
      await action();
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

  return (
    <>
      <HeroScreen
        testID="child-detail"
        circles={CIRCLES}
        header={
          <>
            <ScreenHeader onBack={navigation.goBack} onDark />
            <View style={styles.summary}>
              <ChildAvatar childId={child.id} size={96} ring />
              <Text style={styles.name} numberOfLines={2} testID="detail-name">
                {child.name}
              </Text>
              <View>
                <StatusPill tone={tone} label={label} />
              </View>
              {detail ? (
                <Text style={styles.presence} testID="detail-presence">
                  {detail}
                </Text>
              ) : null}
            </View>
          </>
        }
      >
        {linked ? (
          <>
            {alerts.length > 0 ? (
              <View style={styles.alerts}>
                {alerts.map(alert => (
                  <AlertCard
                    key={alert.key}
                    alert={alert}
                    testID={`detail-alert-${alert.key}`}
                  />
                ))}
              </View>
            ) : null}
            <Text style={styles.heading}>Phone</Text>
            <View style={styles.card} testID="detail-phone">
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
        ) : (
          <View testID="detail-waiting">
            <LinkPhoneCard
              childName={child.name}
              onShowCode={() =>
                navigation.navigate('AddChild', {
                  childId: child.id,
                  childName: child.name,
                })
              }
            />
          </View>
        )}

        <Text style={[styles.heading, styles.manage]}>Manage</Text>
        <View style={styles.actions}>
          <ListRow
            testID="detail-rename"
            icon="edit"
            title="Rename"
            onPress={() => setRenaming(true)}
            disabled={busy}
          />
          {linked ? (
            <ListRow
              testID="detail-unlink"
              icon="unlink"
              title="Unlink phone"
              tone="danger"
              onPress={confirmUnlink}
              disabled={busy}
            />
          ) : null}
          <ListRow
            testID="detail-remove"
            icon="trash"
            title="Remove child"
            tone="danger"
            onPress={confirmRemove}
            disabled={busy}
          />
        </View>
      </HeroScreen>

      <RenameChildModal
        visible={renaming}
        currentName={child.name}
        onCancel={() => setRenaming(false)}
        onSave={async name => {
          await renameChild(parentUid!, child.id, name);
          setRenaming(false);
        }}
      />
    </>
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    ...typography.body,
    textAlign: 'center',
  },
  summary: {
    alignItems: 'center',
    marginTop: -spacing.lg,
  },
  name: {
    ...typography.title,
    color: colors.textOnPrimary,
    // Keeps long names clear of the pink circle.
    maxWidth: '68%',
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: 6,
  },
  presence: {
    ...typography.caption,
    fontSize: 14,
    color: colors.textOnPrimarySoft,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  alerts: {
    marginTop: -12,
    marginBottom: spacing.lg,
  },
  heading: {
    ...typography.heading,
    fontSize: 18,
    marginBottom: spacing.sm,
  },
  manage: {
    marginTop: spacing.lg,
  },
  card: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.xl,
    backgroundColor: colors.peachLight,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  infoLabel: {
    ...typography.body,
    fontSize: 15,
  },
  infoValue: {
    ...typography.label,
    fontSize: 15,
    lineHeight: 24,
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: spacing.md,
  },
  actions: {
    gap: 10,
  },
});
