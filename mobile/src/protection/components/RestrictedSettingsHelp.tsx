import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SecondaryButton, TextLink } from '../../shared/components';
import { colors, radius, spacing, typography } from '../../theme';
import { protectionActions } from '../protectionActions';

type Props = {
  /** One more line, for what else can block a switch on this phone. */
  note?: string;
};

/** "A switch is greyed out?": what to do if Android blocks a setting. */
export function RestrictedSettingsHelp({ note }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <View style={styles.link}>
        <TextLink
          testID="restricted-help-link"
          title={open ? 'Hide help' : 'A switch is greyed out?'}
          onPress={() => setOpen(value => !value)}
        />
      </View>
      {open ? (
        <View style={styles.help} testID="restricted-help">
          <Text style={styles.text}>
            Android blocks these settings for apps installed from an APK file.
            To allow them:
          </Text>
          <Text style={styles.text}>
            1. Tap "Open App info" below.{'\n'}
            2. Tap ⋮ (top right) → "Allow restricted settings" and confirm.
            {'\n'}
            3. Come back and try again.
          </Text>
          {note ? <Text style={styles.text}>{note}</Text> : null}
          <SecondaryButton
            testID="open-app-settings-button"
            title="Open App info"
            onPress={protectionActions.openAppSettings}
            style={styles.button}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  link: {
    alignItems: 'center',
    marginTop: spacing.md,
  },
  help: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  text: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: spacing.xs,
  },
  button: {
    marginTop: 12,
  },
});
