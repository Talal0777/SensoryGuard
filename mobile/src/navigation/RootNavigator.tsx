import React, { useEffect, useState } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '../theme';
import type { RootStackParamList } from './types';
import { useAuth } from '../auth/AuthProvider';
import { useRole } from '../shared/state/RoleProvider';
import {
  SPLASH_DURATION_MS,
  SplashScreen,
} from '../onboarding/screens/SplashScreen';
import { RoleSelectScreen } from '../onboarding/screens/RoleSelectScreen';
import { LoginScreen } from '../auth/screens/LoginScreen';
import { SignUpScreen } from '../auth/screens/SignUpScreen';
import { ForgotPasswordScreen } from '../auth/screens/ForgotPasswordScreen';
import { ParentHomeScreen } from '../parent/screens/ParentHomeScreen';
import { ChildHomeScreen } from '../child/screens/ChildHomeScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

function useMinimumDelay(ms: number): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return done;
}

/**
 * Shows only the screens that make sense right now:
 *   loading            → Splash
 *   no role chosen     → RoleSelect
 *   child              → ChildHome
 *   parent, logged out → Login, SignUp, ForgotPassword
 *   parent, logged in  → ParentHome
 * Changing the role or logging in/out switches the screens automatically.
 */
export function RootNavigator() {
  const { role, loading: roleLoading } = useRole();
  const { profile, initializing } = useAuth();
  const splashDone = useMinimumDelay(SPLASH_DURATION_MS);

  const showSplash = !splashDone || roleLoading || initializing;

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade',
      }}
    >
      {showSplash ? (
        <Stack.Screen name="Splash" component={SplashScreen} />
      ) : role === null ? (
        <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
      ) : role === 'child' ? (
        <Stack.Screen name="ChildHome" component={ChildHomeScreen} />
      ) : profile === null ? (
        <Stack.Group screenOptions={{ animation: 'slide_from_right' }}>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="SignUp" component={SignUpScreen} />
          <Stack.Screen
            name="ForgotPassword"
            component={ForgotPasswordScreen}
          />
        </Stack.Group>
      ) : (
        <Stack.Screen name="ParentHome" component={ParentHomeScreen} />
      )}
    </Stack.Navigator>
  );
}
