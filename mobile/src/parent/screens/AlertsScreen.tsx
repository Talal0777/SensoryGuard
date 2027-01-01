import React, { useRef } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarSpace } from '../../navigation/TabBar';
import type { ParentTabScreenProps } from '../../navigation/types';
import type { ChildRecord } from '../../family/types';
import {
  ChildAvatar,
  FormMessage,
  IconBadge,
  PastelCard,
} from '../../shared/components';
import { FocusStatusBar } from '../../shared/components/FocusStatusBar';
import { colors, pastels, spacing, typography } from '../../theme';
import { getChildAlerts } from '../childAlerts';
import { AlertCard } from '../components/AlertCard';
import { LinkPhoneCard } from '../components/LinkPhoneCard';
import { useFamily } from '../FamilyProvider';

/** "No warnings right now." / "2 phones need your attention." */
export function summarize(children: ChildRecord[], nowMs: number): string {
  if (children.length === 0) {
    return "Warnings about your children's phones will show here.";
  }
  const needAttention = children.filter(
    child => getChildAlerts(child, nowMs).length > 0,
  ).length;
  if (needAttention === 0) {
    return 'No warnings right now.';
  }
  return needAttention === 1
    ? '1 phone needs your attention.'
    : `${needAttention} phones need your attention.`;
}

/** Every warning about every child, children with warnings first. */
export function AlertsScreen({ navigation }: ParentTabScreenProps<'Alerts'>) {
  const insets = useSafeAreaInsets();
  const bottomSpace = useTabBarSpace();
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTop(scrollRef);
  const { children, loading, error, statusMs } = useFamily();

  const groups = children
    .map(child => ({ child, alerts: getChildAlerts(child, statusMs) }))
    .sort((a, b) => Number(b.alerts.length > 0) - Number(a.alerts.length > 0));

  return (
    <View style={styles.screen}>
      <FocusStatusBar />
      <ScrollView
        ref={scrollRef}
        testID="alerts"
        style={{ marginTop: insets.top }}
        contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title} accessibilityRole="header">
          Alerts
        </Text>
        <FormMessage message={error} />
        {loading ? (
          <ActivityIndicator
            color={colors.primary}
            size="large"
            style={styles.loader}
          />
        ) : error && children.length === 0 ? null : (
          <Text style={styles.summary} testID="alerts-summary">
            {summarize(children, statusMs)}
          </Text>
        )}

        {groups.map(({ child, alerts }) => (
          <View
            key={child.id}
            style={styles.group}
            testID={`alerts-${child.id}`}
          >
            <View style={styles.childRow}>
              <ChildAvatar childId={child.id} size={40} />
              <Text style={styles.childName} numberOfLines={1}>
                {child.name}
              </Text>
              {alerts.length > 0 ? (
                <Text style={styles.count}>
                  {`${alerts.length} ${
                    alerts.length === 1 ? 'warning' : 'warnings'
                  }`}
                </Text>
              ) : null}
            </View>
            {child.status !== 'connected' && !child.usesChildMode ? (
              <View style={styles.link}>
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
            ) : alerts.length > 0 ? (
              alerts.map(alert => (
                <AlertCard
                  key={alert.key}
                  alert={alert}
                  testID={`alert-${child.id}-${alert.key}`}
                />
              ))
            ) : (
              <PastelCard
                tone={child.protectionOn ? 'green' : 'lavender'}
                style={styles.ok}
              >
                <IconBadge
                  icon="shield"
                  color={pastels[child.protectionOn ? 'green' : 'lavender'].ink}
                />
                <Text style={styles.okText}>
                  {child.status !== 'connected'
                    ? `${child.name} has no phone of their own. Child mode protects them on yours.`
                    : child.protectionOn
                    ? `${child.name}'s phone is protected.`
                    : `Waiting for ${child.name}'s phone to report.`}
                </Text>
              </PastelCard>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
  },
  title: {
    ...typography.title,
  },
  summary: {
    ...typography.body,
    fontSize: 15,
  },
  loader: {
    marginVertical: spacing.xxl,
  },
  group: {
    marginTop: spacing.lg,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  childName: {
    ...typography.heading,
    fontSize: 18,
    flex: 1,
    marginHorizontal: 12,
  },
  count: {
    ...typography.caption,
    fontSize: 14,
  },
  link: {
    marginTop: 12,
  },
  ok: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  okText: {
    ...typography.label,
    flex: 1,
    marginLeft: 14,
  },
});
