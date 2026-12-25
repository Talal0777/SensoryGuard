import React from 'react';
import { StatusBar } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

/**
 * Status bar icons for the screen in front. Screens underneath stay mounted,
 * so only the focused one may choose: light icons on navy, dark on white.
 */
export function FocusStatusBar({ light = false }: { light?: boolean }) {
  const focused = useIsFocused();
  return focused ? (
    <StatusBar barStyle={light ? 'light-content' : 'dark-content'} />
  ) : null;
}
