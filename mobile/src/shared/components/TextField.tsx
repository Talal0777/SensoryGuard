import React, { forwardRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { colors, fonts, radius, spacing, typography } from '../../theme';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string | null;
  hint?: string;
  /** Shows a Show/Hide toggle and hides the text by default. */
  password?: boolean;
};

/** Labelled text input with error and hint text underneath. */
export const TextField = forwardRef<TextInputInstance, Props>(
  function TextFieldInner(
    {
      label,
      error,
      hint,
      password = false,
      testID,
      onFocus,
      onBlur,
      ...inputProps
    },
    ref,
  ) {
    const [focused, setFocused] = useState(false);
    const [hidden, setHidden] = useState(password);

    return (
      <View style={styles.container}>
        <Text style={styles.label}>{label}</Text>
        <View
          style={[
            styles.inputRow,
            focused && styles.inputFocused,
            !!error && styles.inputError,
          ]}
        >
          <TextInput
            {...inputProps}
            ref={ref}
            testID={testID}
            style={styles.input}
            placeholderTextColor={colors.textMuted}
            secureTextEntry={hidden}
            autoCapitalize={password ? 'none' : inputProps.autoCapitalize}
            autoCorrect={password ? false : inputProps.autoCorrect}
            accessibilityLabel={label}
            onFocus={event => {
              setFocused(true);
              onFocus?.(event);
            }}
            onBlur={event => {
              setFocused(false);
              onBlur?.(event);
            }}
          />
          {password ? (
            <Pressable
              onPress={() => setHidden(value => !value)}
              accessibilityRole="button"
              accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
              hitSlop={8}
              testID={testID ? `${testID}-toggle` : undefined}
            >
              <Text style={styles.toggle}>{hidden ? 'Show' : 'Hide'}</Text>
            </Pressable>
          ) : null}
        </View>
        {error ? (
          <Text
            style={styles.error}
            testID={testID ? `${testID}-error` : undefined}
          >
            {error}
          </Text>
        ) : hint ? (
          <Text style={styles.hint}>{hint}</Text>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.label,
    fontSize: 14,
    marginBottom: spacing.xs,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
  },
  inputFocused: {
    borderColor: colors.primary,
  },
  inputError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  toggle: {
    ...typography.label,
    fontSize: 14,
    color: colors.primary,
    marginLeft: spacing.sm,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    marginTop: spacing.xs,
  },
  hint: {
    ...typography.caption,
    marginTop: spacing.xs,
  },
});
