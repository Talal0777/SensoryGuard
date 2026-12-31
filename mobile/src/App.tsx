import React from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AuthProvider } from './auth/AuthProvider';
import { RootNavigator } from './navigation/RootNavigator';
import { FamilyProvider } from './parent/FamilyProvider';
import { RoleProvider } from './shared/state/RoleProvider';
import { colors } from './theme';

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.background,
    text: colors.textPrimary,
    border: colors.border,
  },
};

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <KeyboardProvider>
        <RoleProvider>
          <AuthProvider>
            <FamilyProvider>
              <NavigationContainer theme={navigationTheme}>
                <RootNavigator />
              </NavigationContainer>
            </FamilyProvider>
          </AuthProvider>
        </RoleProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
