import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { deleteAccount } from '../../auth/accountService';
import { getAuthErrorMessage } from '../../auth/authErrors';
import type { AuthProfile } from '../../auth/session';
import {
  FormMessage,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { colors, radius, spacing, typography } from '../../theme';

type DeleteProps = {
  visible: boolean;
  profile: AuthProfile;
  onClose: () => void;
};

/** Asks the parent to confirm who they are, then deletes the account. */
export function DeleteAccountModal({ visible, profile, onClose }: DeleteProps) {
  const method = profile.signInMethod;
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
      const deleted = await deleteAccount(profile, password);
      if (!deleted) {
        setWorking(false);
      }
      // Deleted: the app is signed out and returns to the login screen.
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
      navigationBarTranslucent
    >
      {/* Android does not resize dialogs: this keeps the buttons visible. */}
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
        <View style={styles.center}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityLabel="Close"
          />
          <View style={styles.dialog} testID="delete-dialog">
            <Text style={styles.dialogTitle}>Delete account</Text>
            <Text style={styles.dialogText}>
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
                method === 'google'
                  ? 'Continue with Google'
                  : 'Delete my account'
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
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
  },
  // The padding is here: KeyboardAvoidingView replaces its own.
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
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
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  cancel: {
    marginTop: spacing.sm,
  },
});
