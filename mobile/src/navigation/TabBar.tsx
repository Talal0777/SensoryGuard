import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getChildAlerts } from '../parent/childAlerts';
import { useFamily } from '../parent/FamilyProvider';
import { Icon, type IconName } from '../shared/components';
import { colors, fonts, radius, shadows, spacing } from '../theme';
import type { ParentTabParamList } from './types';

const BAR_HEIGHT = 72;
const BAR_MARGIN = 12;

const ICONS: Record<keyof ParentTabParamList, IconName> = {
  Home: 'home',
  Reports: 'chart',
  Alerts: 'bell',
  Settings: 'user',
};

/** Room a tab screen leaves at the end, so the bar covers nothing. */
export function useTabBarSpace(): number {
  const { bottom } = useSafeAreaInsets();
  return bottom + BAR_MARGIN + BAR_HEIGHT + spacing.lg;
}

/** Floating white tab bar. A red dot on Alerts means there are warnings. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { children, statusMs } = useFamily();
  const warnings = children.reduce(
    (sum, child) => sum + getChildAlerts(child, statusMs).length,
    0,
  );

  return (
    <View
      style={[styles.bar, { bottom: bottom + BAR_MARGIN }]}
      accessibilityRole="tablist"
    >
      {state.routes.map((route, index) => {
        const selected = state.index === index;
        const color = selected ? colors.primary : colors.textSecondary;
        const showDot = route.name === 'Alerts' && warnings > 0;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!selected && !event.defaultPrevented) {
            navigation.navigate(route.name, route.params);
          }
        };

        return (
          <Pressable
            key={route.key}
            testID={`tab-${route.name.toLowerCase()}`}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={
              showDot
                ? `Alerts, ${warnings} ${
                    warnings === 1 ? 'warning' : 'warnings'
                  }`
                : route.name
            }
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
          >
            <TabIcon selected={selected}>
              <Icon
                name={ICONS[route.name as keyof ParentTabParamList]}
                size={24}
                color={color}
                strokeWidth={selected ? 2.4 : 1.8}
              />
              {showDot ? <View style={styles.dot} testID="alerts-dot" /> : null}
            </TabIcon>
            <Text
              style={[
                styles.label,
                selected && styles.labelSelected,
                { color },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {route.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The selected tab's icon grows a little. */
function TabIcon({
  selected,
  children,
}: {
  selected: boolean;
  children: React.ReactNode;
}) {
  const scale = useRef(new Animated.Value(selected ? 1.12 : 1)).current;
  useEffect(() => {
    const animation = Animated.timing(scale, {
      toValue: selected ? 1.12 : 1,
      duration: 160,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [scale, selected]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    height: BAR_HEIGHT,
    flexDirection: 'row',
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    ...shadows.floating,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 5,
  },
  labelSelected: {
    fontFamily: fonts.bold,
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.white,
    backgroundColor: colors.danger,
  },
});
