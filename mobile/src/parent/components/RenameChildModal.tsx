import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import {
  FormMessage,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { MAX_CHILD_NAME_LENGTH } from '../../pairing/familyRepository';
import { colors, radius, spacing, typography } from '../../theme';

type Props = {
  visible: boolean;
  currentName: string;
  onCancel: () => void;
  /** Saves the new name; throws if it could not be saved. */
  onSave: (name: string) => Promise<void>;
};

/** Small dialog to change a child's name. */
export function RenameChildModal({
  visible,
  currentName,
  onCancel,
  onSave,
}: Props) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(currentName);
      setError(null);
      setSaving(false);
    }
  }, [visible, currentName]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter your child's name.");
      return;
    }
    if (trimmed === currentName) {
      onCancel();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(trimmed);
    } catch {
      setError("Couldn't save the name. Check your internet connection.");
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* Android does not resize dialogs: this keeps the buttons visible. */}
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
        <View style={styles.center}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onCancel}
            accessibilityLabel="Close"
          />
          <View style={styles.dialog} testID="rename-dialog">
            <Text style={styles.title}>Rename child</Text>
            <TextField
              testID="rename-input"
              label="Child's name"
              value={name}
              onChangeText={text => {
                setName(text);
                setError(null);
              }}
              maxLength={MAX_CHILD_NAME_LENGTH}
              autoCapitalize="words"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={save}
            />
            <FormMessage message={error} testID="rename-error" />
            <PrimaryButton
              testID="rename-save"
              title="Save"
              onPress={save}
              loading={saving}
            />
            <SecondaryButton
              testID="rename-cancel"
              title="Cancel"
              onPress={onCancel}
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
  title: {
    ...typography.heading,
    marginBottom: spacing.md,
  },
  cancel: {
    marginTop: spacing.sm,
  },
});
