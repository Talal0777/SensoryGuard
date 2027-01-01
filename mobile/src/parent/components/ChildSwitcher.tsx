import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../navigation/types';
import type { ChildRecord } from '../../family/types';
import { ChildAvatar, Icon, IconBadge } from '../../shared/components';
import type { StatusTone } from '../../shared/components/StatusPill';
import {
  colors,
  fonts,
  radius,
  shadows,
  spacing,
  typography,
} from '../../theme';
import { getChildAlerts } from '../childAlerts';
import { describePresence } from '../describePresence';
import { useFamily } from '../FamilyProvider';

const DOT_COLOURS: Record<StatusTone, string> = {
  success: colors.online,
  warning: colors.warning,
  neutral: colors.textMuted,
};

type Props = {
  child: ChildRecord;
  /** "card" is the wide one on Home, "chip" the small one on Reports. */
  variant: 'card' | 'chip';
};

/** Shows the selected child. Tapping it opens the list to switch or add. */
export function ChildSwitcher({ child, variant }: Props) {
  const { statusMs, setListOpen } = useFamily();
  const { tone, label, detail } = describePresence(child, statusMs);

  return (
    <Pressable
      testID="child-switcher"
      onPress={() => setListOpen(true)}
      accessibilityRole="button"
      accessibilityLabel={`${child.name}, ${label}`}
      accessibilityHint="Switch or add a child"
      style={({ pressed }) => [
        variant === 'card' ? styles.card : styles.chip,
        pressed && styles.pressed,
      ]}
    >
      <ChildAvatar childId={child.id} size={variant === 'card' ? 48 : 34} />
      {variant === 'card' ? (
        <View style={styles.cardText}>
          <Text style={styles.name} numberOfLines={1} testID="selected-child">
            {child.status !== 'connected' && child.usesChildMode
              ? child.name
              : `${child.name}'s phone`}
          </Text>
          <View style={styles.status}>
            <View
              style={[styles.dot, { backgroundColor: DOT_COLOURS[tone] }]}
            />
            <Text style={styles.statusLabel}>{label}</Text>
            {detail ? (
              <Text
                style={styles.detail}
                numberOfLines={1}
                testID="child-presence"
              >
                {`· ${detail}`}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <Text style={styles.chipText} numberOfLines={1}>
          {child.name}
        </Text>
      )}
      <Icon
        name="down"
        color={colors.textPrimary}
        size={variant === 'card' ? 22 : 18}
      />
    </Pressable>
  );
}

/**
 * The list opened by ChildSwitcher. Rendered once, above the tabs, so it can
 * fade out smoothly while the screen behind it changes to another child.
 */
export function ChildList() {
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { children, statusMs, selected, selectChild, listOpen, setListOpen } =
    useFamily();
  const onClose = () => setListOpen(false);

  const pick = (childId: string) => {
    onClose();
    selectChild(childId);
  };

  const addChild = () => {
    onClose();
    navigation.navigate('AddChild');
  };

  return (
    <Modal
      visible={listOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: insets.top + spacing.md,
            paddingBottom: insets.bottom + spacing.md,
          },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View style={styles.list} testID="child-list">
          <ScrollView
            style={styles.listScroll}
            showsVerticalScrollIndicator={false}
          >
            {children.map(child => {
              const isSelected = child.id === selected?.id;
              const { tone, label } = describePresence(child, statusMs);
              const warnings = getChildAlerts(child, statusMs).length;
              const status =
                warnings === 0
                  ? label
                  : `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`;
              return (
                <Pressable
                  key={child.id}
                  testID={`child-option-${child.id}`}
                  onPress={() => pick(child.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${child.name}, ${status}`}
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    styles.option,
                    isSelected && styles.optionSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <ChildAvatar childId={child.id} size={44} />
                  <View style={styles.cardText}>
                    <Text style={styles.name} numberOfLines={1}>
                      {child.name}
                    </Text>
                    <View style={styles.status}>
                      <View
                        style={[
                          styles.dot,
                          {
                            backgroundColor:
                              warnings > 0 ? colors.danger : DOT_COLOURS[tone],
                          },
                        ]}
                      />
                      <Text style={styles.statusLabel}>{status}</Text>
                    </View>
                  </View>
                  {isSelected ? <Icon name="check" strokeWidth={2.6} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.divider} />
          <Pressable
            testID="add-child-button"
            onPress={addChild}
            accessibilityRole="button"
            accessibilityLabel="Add child"
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          >
            <IconBadge icon="plus" background={colors.primaryLight} />
            <View style={styles.cardText}>
              <Text style={styles.name}>Add child</Text>
              <Text style={styles.statusLabel}>Link another phone</Text>
            </View>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: spacing.md,
    borderRadius: 20,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 180,
    minHeight: 44,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    ...shadows.card,
  },
  chipText: {
    ...typography.label,
    fontSize: 15,
    flexShrink: 1,
    marginHorizontal: spacing.sm,
  },
  pressed: {
    opacity: 0.8,
  },
  cardText: {
    flex: 1,
    marginHorizontal: 12,
  },
  name: {
    ...typography.label,
    fontSize: 17,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusLabel: {
    ...typography.caption,
    fontFamily: fonts.medium,
  },
  detail: {
    ...typography.caption,
    flexShrink: 1,
    marginLeft: 4,
  },
  backdrop: {
    flex: 1,
    paddingHorizontal: spacing.screen,
    backgroundColor: colors.backdrop,
  },
  list: {
    flexShrink: 1,
    padding: 10,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
  },
  listScroll: {
    flexGrow: 0,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.lg,
  },
  optionSelected: {
    backgroundColor: colors.primaryLight,
  },
  divider: {
    height: 1,
    marginVertical: 6,
    marginHorizontal: 10,
    backgroundColor: colors.border,
  },
});
