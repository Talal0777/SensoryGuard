import React, { useState } from 'react';
import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { navigationTheme } from '../navigation/theme';
import { colors } from '../theme';
import { ChildModeOnScreen } from './screens/ChildModeOnScreen';
import { EnterPinScreen } from './screens/EnterPinScreen';
import { ForgotPinScreen } from './screens/ForgotPinScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { useOpenRequest } from './useOpenRequest';

/** The only screens that exist while a child has the phone. */
export type ChildModeParamList = {
  ChildModeOn: undefined;
  EnterPin: undefined;
  ForgotPin: undefined;
  Summary: undefined;
};

export type ChildModeScreenProps<T extends keyof ChildModeParamList> =
  NativeStackScreenProps<ChildModeParamList, T>;

const Stack = createNativeStackNavigator<ChildModeParamList>();

/**
 * Has its own navigation, apart from the rest of the app: there is no way from
 * here to another screen, and links from outside are not followed. The
 * notification and the "still using" question open one of these screens.
 */
export function ChildModeNavigator({ stopped }: { stopped: boolean }) {
  const navigation = useNavigationContainerRef<ChildModeParamList>();
  const [ready, setReady] = useState(false);
  useOpenRequest(ready && !stopped, screen =>
    navigation.navigate(
      screen === 'enter_pin' ? 'EnterPin' : 'ChildModeOn',
      undefined,
      { pop: true },
    ),
  );

  return (
    <NavigationContainer
      ref={navigation}
      theme={navigationTheme}
      onReady={() => setReady(true)}
    >
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        {stopped ? (
          <Stack.Screen
            name="Summary"
            component={SummaryScreen}
            options={{ animation: 'fade' }}
          />
        ) : (
          <Stack.Group>
            <Stack.Screen
              name="ChildModeOn"
              component={ChildModeOnScreen}
              options={{ animation: 'fade' }}
            />
            <Stack.Screen name="EnterPin" component={EnterPinScreen} />
            <Stack.Screen name="ForgotPin" component={ForgotPinScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
