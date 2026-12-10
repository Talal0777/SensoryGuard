import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { logOut } from '../../auth/authService';
import { PrimaryButton } from '../../shared/components';
import { ModePlaceholder } from '../../shared/components/ModePlaceholder';
import { useRole } from '../../shared/state/RoleProvider';
import { colors, radius, spacing, typography } from '../../theme';

export function ParentHomeScreen() {
  const { profile } = useAuth();
  const { resetRole } = useRole();
  const [loggingOut, setLoggingOut] = useState(false);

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

  return (
    <ModePlaceholder
      title={firstName ? `Hi, ${firstName}` : 'Parent mode'}
      description="Here you'll add your child's phone and see reports of blocked Shorts."
      nextSteps={[
        'Add a child with a QR code',
        'View session reports',
        'Get alerts for harmful Shorts',
      ]}
      onResetRole={handleResetRole}
      actions={
        <PrimaryButton
          testID="logout-button"
          title="Log out"
          onPress={confirmLogOut}
          loading={loggingOut}
        />
      }
    >
      <View style={styles.account} testID="account-card">
        <Text style={styles.accountLabel}>Signed in as</Text>
        <Text style={styles.accountEmail}>{profile?.email ?? 'Unknown'}</Text>
      </View>
    </ModePlaceholder>
  );
}

const styles = StyleSheet.create({
  account: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  accountLabel: {
    ...typography.caption,
  },
  accountEmail: {
    ...typography.label,
    marginTop: spacing.xs,
  },
});
