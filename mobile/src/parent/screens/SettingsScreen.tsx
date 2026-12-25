import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { currentSignInMethod } from '../../auth/accountService';
import { useAuth } from '../../auth/AuthProvider';
import { logOut } from '../../auth/authService';
import { APP_VERSION } from '../../config/app';
import { useTabBarSpace } from '../../navigation/TabBar';
import type { ParentTabScreenProps } from '../../navigation/types';
import { HeroScreen, ListRow, SecondaryButton } from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import { colors, fonts, spacing, typography } from '../../theme';
import { DeleteAccountModal } from '../components/DeleteAccountModal';

const CIRCLES = [
  { left: -50, top: -60, size: 160 },
  { right: -26, top: 148, size: 96 },
  { right: 76, top: 46, size: 28 },
];

/** Parent settings: account, privacy, about, log out and delete account. */
export function SettingsScreen({
  navigation,
}: ParentTabScreenProps<'Settings'>) {
  const { profile } = useAuth();
  const { resetRole } = useRole();
  const bottomSpace = useTabBarSpace();
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const signInMethod = currentSignInMethod();

  const name = profile?.displayName?.trim() || 'Your account';
  const initial = (profile?.displayName?.trim() || profile?.email || '?')
    .charAt(0)
    .toUpperCase();

  const confirmLogOut = () => {
    Alert.alert('Log out?', 'You can log back in at any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          try {
            await logOut();
            // The auth listener switches back to the login screen.
          } catch {
            setLoggingOut(false);
            Alert.alert("Couldn't log out", 'Please try again.');
          }
        },
      },
    ]);
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete your account?',
      "All your children's history will be deleted and their phones will be unlinked. This cannot be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => setDeleting(true),
        },
      ],
    );
  };

  const handleResetRole = async () => {
    await logOut().catch(() => undefined);
    await resetRole();
  };

  return (
    <>
      <HeroScreen
        testID="settings"
        circles={CIRCLES}
        bottomSpace={bottomSpace}
        header={
          <View style={styles.header}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText} maxFontSizeMultiplier={1.2}>
                {initial}
              </Text>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            {profile?.email ? (
              <Text style={styles.email} numberOfLines={1}>
                {profile.email}
              </Text>
            ) : null}
          </View>
        }
      >
        <View style={styles.rows}>
          <ListRow
            testID="account-row"
            icon="user"
            title="Account"
            subtitle={
              signInMethod === 'google'
                ? 'Signed in with Google'
                : 'Signed in with email'
            }
            arrow
            onPress={() => navigation.navigate('Info', { page: 'account' })}
          />
          <ListRow
            testID="privacy-row"
            icon="shield"
            title="Privacy"
            subtitle="What SensoryGuard keeps"
            arrow
            onPress={() => navigation.navigate('Info', { page: 'privacy' })}
          />
          <ListRow
            testID="about-row"
            icon="info"
            title="About"
            subtitle={`Version ${APP_VERSION}`}
            arrow
            onPress={() => navigation.navigate('Info', { page: 'about' })}
          />
        </View>
        <View style={[styles.rows, styles.accountRows]}>
          <ListRow
            testID="logout-button"
            icon="logout"
            title={loggingOut ? 'Logging out…' : 'Log out'}
            onPress={confirmLogOut}
            disabled={loggingOut}
          />
          <ListRow
            testID="delete-account-button"
            icon="trash"
            title="Delete account"
            tone="danger"
            onPress={confirmDelete}
          />
        </View>

        {__DEV__ ? (
          <SecondaryButton
            testID="reset-role-button"
            title="Change role (development build)"
            onPress={handleResetRole}
            style={styles.devButton}
          />
        ) : null}
      </HeroScreen>

      <DeleteAccountModal
        visible={deleting}
        method={signInMethod}
        onClose={() => setDeleting(false)}
      />
    </>
  );
}

const AVATAR_SIZE = 92;

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    // Keeps long names clear of the pink circle.
    paddingHorizontal: 52,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 4,
    borderColor: colors.white,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.extraBold,
    fontSize: 38,
    lineHeight: 48,
    color: colors.primary,
  },
  name: {
    ...typography.title,
    fontSize: 24,
    lineHeight: 32,
    color: colors.textOnPrimary,
    marginTop: 10,
  },
  email: {
    ...typography.body,
    fontSize: 15,
    color: colors.textOnPrimarySoft,
  },
  rows: {
    gap: 10,
  },
  accountRows: {
    marginTop: spacing.lg,
  },
  devButton: {
    marginTop: spacing.xl,
  },
});
