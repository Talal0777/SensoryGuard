import React from 'react';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { ChildList } from '../parent/components/ChildSwitcher';
import { FamilyProvider } from '../parent/FamilyProvider';
import { AlertsScreen } from '../parent/screens/AlertsScreen';
import { ParentHomeScreen } from '../parent/screens/ParentHomeScreen';
import { ReportsScreen } from '../parent/screens/ReportsScreen';
import { SettingsScreen } from '../parent/screens/SettingsScreen';
import { colors } from '../theme';
import { TabBar } from './TabBar';
import type { ParentTabParamList } from './types';

const Tab = createBottomTabNavigator<ParentTabParamList>();

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

/** The logged-in parent's main screens, with a floating tab bar. */
export function ParentTabs() {
  return (
    <FamilyProvider>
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
    </FamilyProvider>
  );
}
