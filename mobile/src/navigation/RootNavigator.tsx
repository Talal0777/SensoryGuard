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
import { WhoAreYouScreen } from '../onboarding/screens/WhoAreYouScreen';
import { LoginScreen } from '../auth/screens/LoginScreen';
import { SignUpScreen } from '../auth/screens/SignUpScreen';
import { ForgotPasswordScreen } from '../auth/screens/ForgotPasswordScreen';
import { EnterCodeScreen } from '../auth/screens/EnterCodeScreen';
import { AddChildScreen } from '../parent/screens/AddChildScreen';
import { ChildDetailScreen } from '../parent/screens/ChildDetailScreen';
import { InfoScreen } from '../parent/screens/InfoScreen';
import { LimitsScreen } from '../parent/screens/LimitsScreen';
import { ChildHomeScreen } from '../child/screens/ChildHomeScreen';
import { ConsentScreen } from '../child/screens/ConsentScreen';
import { ScanCodeScreen } from '../child/screens/ScanCodeScreen';
import { setOpenChildMode } from '../childMode/openChildMode';
import { useOpenRequest } from '../childMode/useOpenRequest';
import { AllowedAppsScreen } from '../childMode/screens/AllowedAppsScreen';
import { ChildModeHistoryScreen } from '../childMode/screens/ChildModeHistoryScreen';
import { GivePhoneScreen } from '../childMode/screens/GivePhoneScreen';
import { NoLimitsScreen } from '../childMode/screens/NoLimitsScreen';
import { RecoveryCodeScreen } from '../childMode/screens/RecoveryCodeScreen';
import { SetPinScreen } from '../childMode/screens/SetPinScreen';
import { ParentTabs } from './ParentTabs';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** First screens fade in; the screens opened from them slide in. */
const FADE = { animation: 'fade' } as const;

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
 *   no role chosen     → RoleSelect, WhoAreYou
 *   child              → ChildHome, ScanCode, Consent (phone signs in anonymously)
 *   parent, logged out → Login, SignUp, ForgotPassword, EnterCode
 *   parent, logged in  → ParentTabs, the pages opened from it, and the way to
 *                        Child mode (GivePhone and its steps)
 * While a child has the phone, none of this exists (see ChildModeGate).
 * Changing the role or logging in/out switches the screens automatically.
 */
export function RootNavigator({ skipSplash }: { skipSplash: boolean }) {
  const { role, loading: roleLoading, wasReset } = useRole();
  const { profile, initializing } = useAuth();
  const splashDone = useMinimumDelay(SPLASH_DURATION_MS);

  const loading = roleLoading || initializing;
  const showSplash = (!splashDone && !skipSplash) || loading;

  // Without a logged-in parent, the quick settings button leads to the first
  // step that is missing. After it, ParentTabs opens "Give phone to child".
  useOpenRequest(!loading && (role !== 'parent' || !profile), screen => {
    if (screen === 'give_phone' && role !== 'child') {
      setOpenChildMode(true).catch(() => undefined);
    }
  });

  const whoAreYou = (
    <Stack.Screen
      name="WhoAreYou"
      component={WhoAreYouScreen}
      options={{ animation: wasReset ? 'fade' : 'slide_from_right' }}
    />
  );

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
        <Stack.Group>
          {/* The first screen of a group is the one that shows. */}
          {wasReset ? whoAreYou : null}
          <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
          {wasReset ? null : whoAreYou}
        </Stack.Group>
      ) : role === 'child' ? (
        <Stack.Group>
          <Stack.Screen name="ChildHome" component={ChildHomeScreen} />
          <Stack.Screen
            name="ScanCode"
            component={ScanCodeScreen}
            options={{ animation: 'slide_from_bottom' }}
          />
          <Stack.Screen
            name="Consent"
            component={ConsentScreen}
            options={{ animation: 'slide_from_right' }}
          />
        </Stack.Group>
      ) : profile === null ? (
        <Stack.Group screenOptions={{ animation: 'slide_from_right' }}>
          <Stack.Screen name="Login" component={LoginScreen} options={FADE} />
          <Stack.Screen name="SignUp" component={SignUpScreen} />
          <Stack.Screen
            name="ForgotPassword"
            component={ForgotPasswordScreen}
          />
          <Stack.Screen name="EnterCode" component={EnterCodeScreen} />
        </Stack.Group>
      ) : (
        <Stack.Group screenOptions={{ animation: 'slide_from_right' }}>
          <Stack.Screen
            name="ParentTabs"
            component={ParentTabs}
            options={FADE}
          />
          <Stack.Screen name="AddChild" component={AddChildScreen} />
          <Stack.Screen name="ChildDetail" component={ChildDetailScreen} />
          <Stack.Screen name="Limits" component={LimitsScreen} />
          <Stack.Screen name="Info" component={InfoScreen} />
          <Stack.Screen name="GivePhone" component={GivePhoneScreen} />
          <Stack.Screen name="AllowedApps" component={AllowedAppsScreen} />
          <Stack.Screen name="NoLimits" component={NoLimitsScreen} />
          <Stack.Screen name="SetPin" component={SetPinScreen} />
          <Stack.Screen name="RecoveryCode" component={RecoveryCodeScreen} />
          <Stack.Screen name="Consent" component={ConsentScreen} />
          <Stack.Screen
            name="ChildModeHistory"
            component={ChildModeHistoryScreen}
          />
        </Stack.Group>
      )}
    </Stack.Navigator>
  );
}
