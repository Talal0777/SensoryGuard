import React from 'react';
import { StyleSheet } from 'react-native';
import type { ChildModeStatus } from '../../native/NativeProtection';
import { protectionActions } from '../../protection/protectionActions';
import { SecondaryButton } from '../../shared/components';
import { InfoCard } from './InfoCard';

/**
 * Android's accessibility shortcut could switch protection off while the child
 * has the phone. Not every phone says whether it is on.
 */
export function ShortcutNote({
  shortcut,
}: {
  shortcut: ChildModeStatus['accessibilityShortcut'];
}) {
  if (shortcut === 'off') {
    return null;
  }
  return shortcut === 'on' ? (
    <InfoCard
      tone="orange"
      icon="warning"
      title="Turn off the shortcut"
      text="The accessibility shortcut is on for SensoryGuard. Your child could use it to switch protection off. In Accessibility, open SensoryGuard protection and switch its shortcut off."
      testID="shortcut-on"
    >
      <SecondaryButton
        testID="shortcut-settings"
        title="Open Accessibility settings"
        onPress={protectionActions.openAccessibilitySettings}
        style={styles.button}
      />
    </InfoCard>
  ) : (
    <InfoCard
      tone="lavender"
      icon="info"
      text="Tip: keep the shortcut for SensoryGuard protection off in Accessibility settings, so your child cannot switch protection off with it."
      testID="shortcut-tip"
    />
  );
}

const styles = StyleSheet.create({
  button: {
    marginTop: 12,
  },
});
