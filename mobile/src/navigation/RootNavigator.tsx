import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '../theme';
import type { RootStackParamList } from './types';
import { SplashScreen } from '../onboarding/screens/SplashScreen';
import { RoleSelectScreen } from '../onboarding/screens/RoleSelectScreen';
import { ParentHomeScreen } from '../parent/screens/ParentHomeScreen';
import { ChildHomeScreen } from '../child/screens/ChildHomeScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="Splash"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="Splash" component={SplashScreen} />
      <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
      <Stack.Screen name="ParentHome" component={ParentHomeScreen} />
      <Stack.Screen name="ChildHome" component={ChildHomeScreen} />
    </Stack.Navigator>
  );
}
