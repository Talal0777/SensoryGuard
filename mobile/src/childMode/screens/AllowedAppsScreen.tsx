import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../auth/AuthProvider';
import type { RootScreenProps } from '../../navigation/types';
import {
  FormMessage,
  IconBadge,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '../../shared/components';
import { colors, fonts, radius, spacing, typography } from '../../theme';
import { readAllowedApps, saveAllowedApps, YOUTUBE } from '../allowedApps';
import { TitleScreen } from '../components/TitleScreen';
import { useInstalledApps } from '../useInstalledApps';

/** A longer list than this gets a search field. */
const SEARCH_FROM = 12;

/** Which apps the child may open. Remembered for each child on this phone. */
export function AllowedAppsScreen({
  navigation,
  route,
}: RootScreenProps<'AllowedApps'>) {
  const { childId } = route.params;
  const { profile } = useAuth();
  const parentUid = profile?.uid ?? '';
  const insets = useSafeAreaInsets();
  const { apps, failed, retry } = useInstalledApps();
  const [allowed, setAllowed] = useState<string[] | null>(null);
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [search, setSearch] = useState('');
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    readAllowedApps(parentUid, childId).then(
      list => active && setAllowed(list),
    );
    return () => {
      active = false;
    };
  }, [parentUid, childId]);

  const toggle = (packageName: string) => {
    setChanged(true);
    setAllowed(
      list =>
        list &&
        (list.includes(packageName)
          ? list.filter(other => other !== packageName)
          : [...list, packageName]),
    );
  };

  const save = async () => {
    if (savingRef.current || !allowed) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveAllowedApps(parentUid, childId, allowed);
      setChanged(false);
      setSaved(true); // Closes this screen, see below.
    } catch {
      Alert.alert("Couldn't save the apps", 'Please try again.');
    }
    savingRef.current = false;
    setSaving(false);
  };

  usePreventRemove(changed, ({ data }) =>
    Alert.alert('Leave without saving?', 'Your changes will be lost.', [
      { text: 'Stay here', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => navigation.dispatch(data.action),
      },
    ]),
  );

  // After usePreventRemove, so that it does not ask about saved changes.
  useEffect(() => {
    if (saved) {
      navigation.goBack();
    }
  }, [saved, navigation]);

  const query = search.trim().toLowerCase();
  const shown = (apps ?? []).filter(app =>
    app.name.toLowerCase().includes(query),
  );

  return (
    <View style={styles.screen}>
      <TitleScreen
        testID="allowed-apps-screen"
        title="Allowed apps"
        subtitle="Your child can open only the apps you turn on. Everything else is locked."
        onBack={navigation.goBack}
        keyboardAware
      >
        <View style={styles.row} accessible testID="app-calls">
          <IconBadge icon="phone" size={42} />
          <View style={styles.body}>
            <Text style={styles.name}>Phone calls</Text>
            <Text style={styles.text}>For emergencies</Text>
          </View>
          <Text style={styles.always}>Always</Text>
        </View>
        {allowed ? (
          <AppRow
            packageName={YOUTUBE}
            name="YouTube"
            text="Shorts limits apply"
            on={allowed.includes(YOUTUBE)}
            onToggle={toggle}
          />
        ) : null}

        {failed ? (
          <>
            <FormMessage message="The apps on this phone could not be read." />
            <SecondaryButton
              testID="apps-retry"
              title="Try again"
              onPress={retry}
            />
          </>
        ) : !apps || !allowed ? (
          <ActivityIndicator
            color={colors.primary}
            size="large"
            style={styles.loader}
            testID="apps-loading"
          />
        ) : (
          <>
            {apps.length > SEARCH_FROM ? (
              <View style={styles.search}>
                <TextField
                  testID="app-search"
                  label="Search apps"
                  placeholder="Name of an app"
                  value={search}
                  onChangeText={setSearch}
                  autoCorrect={false}
                  returnKeyType="search"
                />
              </View>
            ) : null}
            {shown.map(app => (
              <AppRow
                key={app.packageName}
                packageName={app.packageName}
                name={app.name}
                icon={app.icon}
                text={
                  app.isBrowser
                    ? 'Shorts in a browser are not counted'
                    : undefined
                }
                on={allowed.includes(app.packageName)}
                onToggle={toggle}
              />
            ))}
            {shown.length === 0 && query ? (
              <Text style={styles.none} testID="no-apps-found">
                No app with this name.
              </Text>
            ) : null}
          </>
        )}
        <Text style={styles.footer}>
          Always work: home screen, keyboard, calls and alarms.{'\n'}
          Always locked: Settings, Play Store and email.
        </Text>
      </TitleScreen>
      <View
        style={[styles.actions, { paddingBottom: insets.bottom + spacing.md }]}
      >
        <PrimaryButton
          testID="save-apps"
          title="Save"
          onPress={save}
          disabled={!allowed || saved}
          loading={saving}
        />
      </View>
    </View>
  );
}

type AppRowProps = {
  packageName: string;
  name: string;
  icon?: string;
  text?: string;
  on: boolean;
  onToggle: (packageName: string) => void;
};

const AppRow = React.memo(function AppRowInner({
  packageName,
  name,
  icon,
  text,
  on,
  onToggle,
}: AppRowProps) {
  return (
    <Pressable
      testID={`app-toggle-${packageName}`}
      onPress={() => onToggle(packageName)}
      accessibilityRole="switch"
      accessibilityLabel={text ? `${name}, ${text}` : name}
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {packageName === YOUTUBE ? (
        <IconBadge icon="shorts" size={42} />
      ) : icon ? (
        <Image source={{ uri: icon }} style={styles.icon} />
      ) : (
        <View style={styles.letter}>
          <Text style={styles.letterText} maxFontSizeMultiplier={1.2}>
            {name.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {name}
        </Text>
        {text ? <Text style={styles.text}>{text}</Text> : null}
      </View>
      {/* Only shows the state: the whole row is the switch. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Switch
          value={on}
          trackColor={{ true: colors.primary, false: colors.textMuted }}
          thumbColor={colors.white}
        />
      </View>
    </Pressable>
  );
});

const ICON_SIZE = 42;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 66,
    marginBottom: 10,
    paddingVertical: spacing.sm,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  letter: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  letterText: {
    fontFamily: fonts.extraBold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.primary,
  },
  body: {
    flex: 1,
    marginHorizontal: 14,
  },
  name: {
    ...typography.label,
  },
  text: {
    ...typography.caption,
  },
  always: {
    ...typography.label,
    fontSize: 14,
    color: colors.success,
  },
  search: {
    marginTop: spacing.sm,
  },
  loader: {
    marginVertical: spacing.xl,
  },
  none: {
    ...typography.body,
    textAlign: 'center',
    marginVertical: spacing.md,
  },
  footer: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  actions: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
