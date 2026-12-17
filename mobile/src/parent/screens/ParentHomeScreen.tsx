import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../../auth/AuthProvider';
import { logOut } from '../../auth/authService';
import {
  FormMessage,
  Logo,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
} from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import { useChildren } from '../../pairing/useChildren';
import { useNow } from '../../shared/hooks/useNow';
import type { ChildRecord } from '../../pairing/types';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';
import { ChildCard } from '../components/ChildCard';
import { getChildAlerts } from '../childAlerts';

/** Material "settings" icon (Apache License 2.0). */
const GEAR_PATH =
  'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z';

/** "All phones are protected" / "1 phone needs your attention". */
export function summarize(children: ChildRecord[], nowMs: number): string {
  if (children.length === 0) {
    return 'Add your child to start protecting their phone on YouTube Shorts.';
  }
  const linked = children.filter(child => child.status === 'connected');
  if (linked.length === 0) {
    return "Link your child's phone to start protecting it.";
  }
  const needAttention = linked.filter(
    child => getChildAlerts(child, nowMs).length > 0,
  ).length;
  if (needAttention > 0) {
    return needAttention === 1
      ? '1 phone needs your attention.'
      : `${needAttention} phones need your attention.`;
  }
  return linked.length === 1
    ? "Your child's phone is protected."
    : `All ${linked.length} phones are protected.`;
}

export function ParentHomeScreen({
  navigation,
}: RootScreenProps<'ParentHome'>) {
  const { profile } = useAuth();
  const { resetRole } = useRole();
  const { children, loading, error } = useChildren(profile?.uid);
  // Refresh "Online" / "Last seen" labels every 30 seconds.
  const nowMs = useNow(30 * 1000);

  const firstName = profile?.displayName?.trim().split(/\s+/)[0];

  const openChild = (child: ChildRecord) =>
    navigation.navigate('ChildDetail', { childId: child.id });

  const handleResetRole = async () => {
    await logOut().catch(() => undefined);
    await resetRole();
  };

  return (
    <ScreenContainer padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        testID="parent-home"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <Logo size={40} />
          <Pressable
            testID="settings-button"
            onPress={() => navigation.navigate('Settings')}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={12}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressed,
            ]}
          >
            <Svg width={24} height={24} viewBox="0 0 24 24">
              <Path d={GEAR_PATH} fill={colors.textSecondary} />
            </Svg>
          </Pressable>
        </View>

        <View style={styles.header}>
          <Text style={styles.title}>
            {firstName ? `Hi, ${firstName}` : 'Welcome'}
          </Text>
          <Text style={styles.subtitle} testID="home-summary">
            {loading ? ' ' : summarize(children, nowMs)}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Your children</Text>

        <FormMessage message={error} testID="children-error" />

        {loading ? (
          <ActivityIndicator
            color={colors.primary}
            style={styles.loader}
            testID="children-loading"
          />
        ) : children.length === 0 ? (
          <View style={styles.empty} testID="children-empty">
            <Text style={styles.emptyTitle}>No children yet</Text>
            <Text style={styles.emptyText}>
              Tap "Add child", then scan the code with your child's phone.
            </Text>
          </View>
        ) : (
          children.map(child => (
            <ChildCard
              key={child.id}
              child={child}
              parentUid={profile?.uid}
              nowMs={nowMs}
              onOpen={openChild}
            />
          ))
        )}

        <PrimaryButton
          testID="add-child-button"
          title="Add child"
          onPress={() => navigation.navigate('AddChild')}
          style={styles.addButton}
        />

        {__DEV__ ? (
          <SecondaryButton
            testID="reset-role-button"
            title="Change role (development build)"
            onPress={handleResetRole}
            style={styles.devButton}
          />
        ) : null}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.title,
  },
  subtitle: {
    ...typography.body,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.heading,
    fontSize: 18,
    marginBottom: spacing.md,
  },
  loader: {
    marginVertical: spacing.lg,
  },
  empty: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    ...typography.label,
    color: colors.primary,
  },
  emptyText: {
    ...typography.body,
    fontSize: 15,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  addButton: {
    marginTop: spacing.sm,
  },
  devButton: {
    marginTop: spacing.xl,
  },
});
