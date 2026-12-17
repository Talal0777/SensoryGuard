import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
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
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  title: {
    ...typography.heading,
    marginBottom: spacing.md,
  },
  cancel: {
    marginTop: spacing.sm,
  },
});
