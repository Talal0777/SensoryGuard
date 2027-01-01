import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { getAuthErrorMessage } from '../../auth/authErrors';
import { logOut } from '../../auth/authService';
import { addQuickButton } from '../../childMode/addQuickButton';
import { isChildModeRunning } from '../../childMode/sharedPhone';
import { useChildMode } from '../../childMode/useChildMode';
import { APP_VERSION } from '../../config/app';
import { useTabBarSpace } from '../../navigation/TabBar';
import type { ParentTabScreenProps } from '../../navigation/types';
import { HeroScreen, ListRow, SecondaryButton } from '../../shared/components';
import { useRole } from '../../shared/state/RoleProvider';
import { colors, fonts, spacing, typography } from '../../theme';
import { formatAgo } from '../../family/presence';
import type { SharedPhone } from '../../family/types';
import { useFamily, useFamilyStore } from '../FamilyProvider';
import { DeleteAccountModal } from '../components/DeleteAccountModal';

const CIRCLES = [
  { left: -50, top: -60, size: 160 },
  { right: -26, top: 148, size: 96 },
  { right: 76, top: 46, size: 28 },
];

/**
 * Parent settings: account, privacy and about, Child mode with its PIN and
 * phones, log out and delete account.
 */
export function SettingsScreen({
  navigation,
}: ParentTabScreenProps<'Settings'>) {
  const { profile } = useAuth();
  const { resetRole } = useRole();
  const bottomSpace = useTabBarSpace();
  const { status: childMode, refresh: refreshChildMode } = useChildMode();
  const { sharedPhones, statusMs } = useFamily();
  const family = useFamilyStore();
  const [removing, setRemoving] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const name = profile?.displayName?.trim() || 'Your account';
  const initial = (profile?.displayName?.trim() || profile?.email || '?')
    .charAt(0)
    .toUpperCase();

  const confirmLogOut = () => {
    const unsent = (childMode?.unsentSessions ?? 0) > 0;
    const text = unsent
      ? 'You can log back in at any time. Some Child mode reports are not sent yet. Without internet they will be lost.'
      : 'You can log back in at any time.';
    Alert.alert('Log out?', text, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          try {
            await logOut();
            // The auth listener switches back to the login screen.
          } catch (error) {
            setLoggingOut(false);
            Alert.alert(
              "Couldn't log out",
              isChildModeRunning(error)
                ? getAuthErrorMessage(error)
                : 'Please try again.',
            );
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

  const confirmRemovePhone = (phone: SharedPhone) => {
    const isThis = phone.id === childMode?.phoneId;
    Alert.alert(
      `Remove ${phone.model}?`,
      isThis
        ? 'This phone is set up again the next time you give it to a child. Reports that it has already sent stay.'
        : 'It can no longer send Child mode reports. What it has already sent stays. If a child has it now, it stays in Child mode until your PIN is entered there.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setRemoving(phone.id);
            try {
              await family.removeSharedPhone(phone.id);
            } catch {
              Alert.alert(
                "Couldn't remove the phone",
                'Check your internet connection and try again.',
              );
            }
            setRemoving(null);
          },
        },
      ],
    );
  };

  const handleResetRole = async () => {
    try {
      await logOut();
    } catch (error) {
      if (isChildModeRunning(error)) {
        Alert.alert("Couldn't change this", getAuthErrorMessage(error));
        return;
      }
    }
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
              profile?.signInMethod === 'google'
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
        {childMode?.pinSet || sharedPhones.length > 0 ? (
          <View testID="child-mode-settings">
            <Text style={styles.heading}>Child mode</Text>
            <View style={styles.rows}>
              {childMode?.pinSet ? (
                <>
                  <ListRow
                    testID="change-pin-row"
                    icon="lock"
                    title="Change PIN"
                    subtitle="Asks for your current PIN first"
                    arrow
                    onPress={() =>
                      navigation.navigate('SetPin', { mode: 'change' })
                    }
                  />
                  <ListRow
                    testID="new-code-row"
                    icon="edit"
                    title="New recovery code"
                    subtitle="The old code stops working"
                    arrow
                    onPress={() =>
                      navigation.navigate('RecoveryCode', { mode: 'new' })
                    }
                  />
                  {childMode.quickSettingsButton === 'added' ? null : (
                    <ListRow
                      testID="quick-button-row"
                      icon="plus"
                      title="Add quick settings button"
                      subtitle="Give the phone to your child from any screen"
                      onPress={async () => {
                        await addQuickButton(childMode.quickSettingsButton);
                        refreshChildMode();
                      }}
                    />
                  )}
                </>
              ) : null}
              {sharedPhones.map(phone => (
                <ListRow
                  key={phone.id}
                  testID={`shared-phone-${phone.id}`}
                  icon="phone"
                  title={
                    removing === phone.id
                      ? 'Removing…'
                      : `Remove ${phone.model}`
                  }
                  subtitle={
                    phone.id === childMode?.phoneId
                      ? 'This phone'
                      : `Last heard from ${formatAgo(
                          phone.lastSeenAtMs,
                          statusMs,
                        )}`
                  }
                  tone="danger"
                  onPress={() => confirmRemovePhone(phone)}
                  disabled={removing !== null}
                />
              ))}
            </View>
          </View>
        ) : null}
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

      {profile ? (
        <DeleteAccountModal
          visible={deleting}
          profile={profile}
          onClose={() => setDeleting(false)}
        />
      ) : null}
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
  heading: {
    ...typography.heading,
    fontSize: 18,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  accountRows: {
    marginTop: spacing.lg,
  },
  devButton: {
    marginTop: spacing.xl,
  },
});
