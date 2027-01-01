import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import {
  FormMessage,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { MAX_CHILD_NAME_LENGTH } from '../../family/familyApi';
import { colors, radius, spacing, typography } from '../../theme';

type Props = {
  visible: boolean;
  title: string;
  /** Empty for a new child. */
  currentName: string;
  /** What to say if `onSave` threw an error. */
  errorText: (error: unknown) => string;
  saveLabel: string;
  /** For the test ids: `${testID}-input`, `${testID}-save`… */
  testID: string;
  onCancel: () => void;
  /** Saves the new name; throws if it could not be saved. */
  onSave: (name: string) => Promise<void>;
};

/** Small dialog with a child's name. */
export function ChildNameModal({
  visible,
  title,
  currentName,
  errorText,
  saveLabel,
  testID,
  onCancel,
  onSave,
}: Props) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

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
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(trimmed);
    } catch (problem) {
      setError(errorText(problem));
      setSaving(false);
    }
    savingRef.current = false;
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
          <View style={styles.dialog} testID={`${testID}-dialog`}>
            <Text style={styles.title}>{title}</Text>
            <TextField
              testID={`${testID}-input`}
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
            <FormMessage message={error} testID={`${testID}-error`} />
            <PrimaryButton
              testID={`${testID}-save`}
              title={saveLabel}
              onPress={save}
              loading={saving}
            />
            <SecondaryButton
              testID={`${testID}-cancel`}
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
