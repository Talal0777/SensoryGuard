import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../../auth/AuthProvider';
import { logOut } from '../../auth/authService';
import {
  confirmIdentity,
  currentSignInMethod,
  deleteAccount,
} from '../../auth/accountService';
import { getAuthErrorMessage } from '../../auth/authErrors';
import { APP_VERSION } from '../../config/app';
import {
  FormMessage,
  Logo,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { ScreenHeader } from '../../shared/components/ScreenHeader';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, spacing, typography } from '../../theme';

/** Parent settings: account, privacy, about, log out and delete account. */
export function SettingsScreen({ navigation }: RootScreenProps<'Settings'>) {
  const { profile } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const signInMethod = currentSignInMethod();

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

  return (
    <ScreenContainer padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        testID="settings"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={navigation.goBack} title="Settings" />

        <Text style={styles.section}>Account</Text>
        <View style={styles.card} testID="account-card">
          <Row label="Name" value={profile?.displayName || 'Not set'} />
          <Row label="Email" value={profile?.email ?? 'Unknown'} />
          <Row
            label="Signed in with"
            value={signInMethod === 'google' ? 'Google' : 'Email and password'}
            last
          />
        </View>

        <Text style={styles.section}>Privacy</Text>
        <View style={styles.card} testID="privacy-card">
          <Text style={styles.body}>
            SensoryGuard keeps only what it needs to protect your children:
          </Text>
          <Bullet text="Your name and email, to sign you in." />
          <Bullet text="Each child's name and their phone's model." />
          <Bullet text="How many Shorts each phone watched and hid per day, and when it was last online." />
          <Bullet text="Each phone's daily screen time, and its most-used apps." />
          <Bullet text="Whether protection, screen time and uninstall protection are on." />
          <Text style={[styles.body, styles.paragraph]}>
            SensoryGuard does not record videos, messages, passwords or anything
            you type. Deleting your account removes all of this data.
          </Text>
        </View>

        <Text style={styles.section}>About</Text>
        <View style={styles.card} testID="about-card">
          <View style={styles.about}>
            <Logo size={40} />
            <View style={styles.aboutText}>
              <Text style={styles.appName}>SensoryGuard</Text>
              <Text style={styles.caption} testID="app-version">
                {`Version ${APP_VERSION}`}
              </Text>
            </View>
          </View>
          <Text style={[styles.body, styles.paragraph]}>
            Real-time protection for children on YouTube Shorts. Final Year
            Project.
          </Text>
        </View>

        <SecondaryButton
          testID="logout-button"
          title={loggingOut ? 'Logging out…' : 'Log out'}
          onPress={confirmLogOut}
          disabled={loggingOut}
          style={styles.logout}
        />
        <SecondaryButton
          testID="delete-account-button"
          title="Delete account"
          tone="danger"
          onPress={confirmDelete}
          style={styles.delete}
        />
      </ScrollView>

      <DeleteAccountModal
        visible={deleting}
        method={signInMethod}
        onClose={() => setDeleting(false)}
      />
    </ScreenContainer>
  );
}

function Row({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Bullet({ text }: { text: string }) {
  return (
    <View style={styles.bullet}>
      <Text style={styles.bulletDot}>•</Text>
      <Text style={[styles.body, styles.bulletText]}>{text}</Text>
    </View>
  );
}

type DeleteProps = {
  visible: boolean;
  method: 'password' | 'google';
  onClose: () => void;
};

/** Asks the parent to confirm who they are, then deletes the account. */
function DeleteAccountModal({ visible, method, onClose }: DeleteProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const close = () => {
    if (working) {
      return;
    }
    setPassword('');
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (method === 'password' && !password) {
      setError('Enter your password.');
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const confirmed = await confirmIdentity(password);
      if (!confirmed) {
        setWorking(false);
        return;
      }
      await deleteAccount();
      // Signed out: the app returns to the login screen.
    } catch (deleteError) {
      setError(getAuthErrorMessage(deleteError));
      setWorking(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityLabel="Close"
        />
        <View style={styles.dialog} testID="delete-dialog">
          <Text style={styles.dialogTitle}>Delete account</Text>
          <Text style={[styles.body, styles.dialogText]}>
            {method === 'google'
              ? 'To confirm, choose your Google account again.'
              : 'To confirm, enter your password.'}
          </Text>
          {method === 'password' ? (
            <TextField
              testID="delete-password-input"
              label="Password"
              value={password}
              onChangeText={text => {
                setPassword(text);
                setError(null);
              }}
              password
              autoFocus
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          ) : null}
          <FormMessage message={error} testID="delete-error" />
          <PrimaryButton
            testID="delete-confirm"
            title={
              method === 'google' ? 'Continue with Google' : 'Delete my account'
            }
            onPress={submit}
            loading={working}
          />
          <SecondaryButton
            testID="delete-cancel"
            title="Cancel"
            onPress={close}
            disabled={working}
            style={styles.cancel}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  section: {
    ...typography.caption,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  card: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surface,
  },
  rowLabel: {
    ...typography.body,
    fontSize: 15,
  },
  rowValue: {
    ...typography.label,
    fontSize: 15,
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: spacing.md,
  },
  body: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
  },
  paragraph: {
    marginTop: spacing.sm,
  },
  bullet: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  bulletDot: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    width: 16,
  },
  bulletText: {
    flex: 1,
  },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  aboutText: {
    marginLeft: spacing.md,
  },
  appName: {
    ...typography.label,
    fontSize: 17,
    fontWeight: '600',
  },
  caption: {
    ...typography.caption,
  },
  logout: {
    marginTop: spacing.xl,
  },
  delete: {
    marginTop: spacing.sm,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  dialog: {
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
  },
  dialogTitle: {
    ...typography.heading,
  },
  dialogText: {
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  cancel: {
    marginTop: spacing.sm,
  },
});
