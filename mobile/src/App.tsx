import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AuthProvider } from './auth/AuthProvider';
import { ChildModeGate } from './childMode/ChildModeGate';
import { RootNavigator } from './navigation/RootNavigator';
import { navigationTheme } from './navigation/theme';
import { FamilyProvider } from './parent/FamilyProvider';
import { RoleProvider } from './shared/state/RoleProvider';

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <KeyboardProvider>
        <ChildModeGate>
          {({ justStopped }) => (
            <RoleProvider>
              <AuthProvider>
                <FamilyProvider>
                  <NavigationContainer theme={navigationTheme}>
                    {/* "Done" on the summary goes straight to Home. */}
                    <RootNavigator skipSplash={justStopped} />
                  </NavigationContainer>
                </FamilyProvider>
              </AuthProvider>
            </RoleProvider>
          )}
        </ChildModeGate>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
