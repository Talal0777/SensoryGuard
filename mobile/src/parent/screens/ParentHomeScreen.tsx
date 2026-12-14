import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
import { removeChild, unlinkChild } from '../../pairing/familyRepository';
import { useNow } from '../../shared/hooks/useNow';
import type { ChildRecord } from '../../pairing/types';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';
import { ChildCard } from '../components/ChildCard';

export function ParentHomeScreen({
  navigation,
}: RootScreenProps<'ParentHome'>) {
  const { profile } = useAuth();
  const { resetRole } = useRole();
  const { children, loading, error } = useChildren(profile?.uid);
  const [loggingOut, setLoggingOut] = useState(false);
  // Refresh "Online" / "Last seen" labels every 30 seconds.
  const nowMs = useNow(30 * 1000);

  const firstName = profile?.displayName?.trim().split(/\s+/)[0];

  const handleLogOut = async () => {
    setLoggingOut(true);
    try {
      await logOut();
      // The auth listener switches back to the login screen.
    } catch {
      setLoggingOut(false);
      Alert.alert('Could not log out', 'Please try again.');
    }
  };

  const confirmLogOut = () => {
    Alert.alert('Log out?', 'You can log back in at any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: handleLogOut },
    ]);
  };

  const handleResetRole = async () => {
    await logOut().catch(() => undefined);
    await resetRole();
  };

  const showCode = (child: ChildRecord) =>
    navigation.navigate('AddChild', {
      childId: child.id,
      childName: child.name,
    });

  const runAction = async (action: () => Promise<void>, failTitle: string) => {
    try {
      await action();
      // The children listener updates the list.
    } catch {
      Alert.alert(failTitle, 'Check your internet connection and try again.');
    }
  };

  const confirmUnlink = (child: ChildRecord) => {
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
              () => unlinkChild(profile!.uid, child),
              "Couldn't unlink the phone",
            ),
        },
      ],
    );
  };

  const confirmRemove = (child: ChildRecord) => {
    Alert.alert(
      `Remove ${child.name}?`,
      `${child.name} will be removed from your list and their phone will be unlinked.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            runAction(
              () => removeChild(profile!.uid, child),
              "Couldn't remove the child",
            ),
        },
      ],
    );
  };

  const manageChild = (child: ChildRecord) => {
    const linked = child.status === 'connected';
    Alert.alert(child.name, 'What would you like to do?', [
      ...(linked
        ? [{ text: 'Unlink phone', onPress: () => confirmUnlink(child) }]
        : []),
      {
        text: 'Remove child',
        style: 'destructive' as const,
        onPress: () => confirmRemove(child),
      },
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  return (
    <ScreenContainer padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        testID="parent-home"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Logo size={44} />
          <Text style={styles.title}>
            {firstName ? `Hi, ${firstName}` : 'Welcome'}
          </Text>
          <Text style={styles.subtitle}>
            Link your child's phone to start protecting it on YouTube Shorts.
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
              Tap "Add child" and scan the code with your child's phone.
            </Text>
          </View>
        ) : (
          children.map(child => (
            <ChildCard
              key={child.id}
              child={child}
              nowMs={nowMs}
              onShowCode={showCode}
              onManage={manageChild}
            />
          ))
        )}

        <PrimaryButton
          testID="add-child-button"
          title="Add child"
          onPress={() => navigation.navigate('AddChild')}
          style={styles.addButton}
        />

        <View style={styles.spacer} />

        <View style={styles.account} testID="account-card">
          <Text style={styles.accountLabel}>Signed in as</Text>
          <Text style={styles.accountEmail}>{profile?.email ?? 'Unknown'}</Text>
        </View>

        <SecondaryButton
          testID="logout-button"
          title={loggingOut ? 'Logging out…' : 'Log out'}
          onPress={confirmLogOut}
        />

        {__DEV__ ? (
          <SecondaryButton
            testID="reset-role-button"
            title="Change role (dev only)"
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
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.title,
    marginTop: spacing.md,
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
  spacer: {
    flex: 1,
    minHeight: spacing.xl,
  },
  account: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  accountLabel: {
    ...typography.caption,
  },
  accountEmail: {
    ...typography.label,
    marginTop: spacing.xs,
  },
  devButton: {
    marginTop: spacing.md,
  },
});
