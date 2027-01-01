import React, { useEffect } from 'react';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { takeOpenChildMode } from '../childMode/openChildMode';
import { useOpenRequest } from '../childMode/useOpenRequest';
import { ChildList } from '../parent/components/ChildSwitcher';
import { AlertsScreen } from '../parent/screens/AlertsScreen';
import { ParentHomeScreen } from '../parent/screens/ParentHomeScreen';
import { ReportsScreen } from '../parent/screens/ReportsScreen';
import { SettingsScreen } from '../parent/screens/SettingsScreen';
import { colors } from '../theme';
import { TabBar } from './TabBar';
import type { ParentTabParamList, RootScreenProps } from './types';

const Tab = createBottomTabNavigator<ParentTabParamList>();

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

/** The logged-in parent's main screens, with a floating tab bar. */
export function ParentTabs({ navigation }: RootScreenProps<'ParentTabs'>) {
  // Child mode was chosen on the first page, before logging in.
  useEffect(() => {
    takeOpenChildMode().then(open => {
      if (open) {
        navigation.navigate('GivePhone');
      }
    });
  }, [navigation]);

  useOpenRequest(true, screen => {
    // If the parent is already on the way to a start, they stay where they are.
    const { routes } = navigation.getState();
    if (
      screen === 'give_phone' &&
      !routes.some(({ name }) => name === 'GivePhone')
    ) {
      navigation.navigate('GivePhone');
    }
  });

  return (
    <>
      <Tab.Navigator
        tabBar={renderTabBar}
        // Android's back goes to Home first, then closes the app.
        backBehavior="firstRoute"
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tab.Screen name="Home" component={ParentHomeScreen} />
        <Tab.Screen name="Reports" component={ReportsScreen} />
        <Tab.Screen name="Alerts" component={AlertsScreen} />
        <Tab.Screen name="Settings" component={SettingsScreen} />
      </Tab.Navigator>
      <ChildList />
    </>
  );
}
