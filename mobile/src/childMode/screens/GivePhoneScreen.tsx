import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../auth/AuthProvider';
import type { RootScreenProps } from '../../navigation/types';
import type { ChildModeStatus } from '../../native/NativeProtection';
import { AddChildModal } from '../../parent/components/AddChildModal';
import { useFamily } from '../../parent/FamilyProvider';
import {
  FormMessage,
  Icon,
  PrimaryButton,
  SecondaryButton,
} from '../../shared/components';
import { colors, radius, spacing, typography } from '../../theme';
import { describeAllowed, readAllowedApps } from '../allowedApps';
import { useChildModeGate } from '../ChildModeGate';
import { ChildRow } from '../components/ChildRow';
import { InfoCard } from '../components/InfoCard';
import { isPhoneReady, PhoneSetup } from '../components/PhoneSetup';
import { ShortcutNote } from '../components/ShortcutNote';
import { TitleScreen } from '../components/TitleScreen';
import { describeLeft } from '../leftToday';
import { START_FAILED, startForChild, startProblem } from '../startChild';
import { isCodeUnseen } from '../unseenCode';
import { useChildMode } from '../useChildMode';
import { useInstalledApps } from '../useInstalledApps';
import { refreshChildren, useRegistration } from '../useRegistration';

/** Notices a switch in Android settings also if no message about it comes. */
const CHECK_MS = 1000;

/**
 * From "Give phone to child" to the start. Everything that a start needs is
 * checked every time; only what is missing is asked for.
 */
export function GivePhoneScreen({
  navigation,
  route,
}: RootScreenProps<'GivePhone'>) {
  const { profile } = useAuth();
  const parentUid = profile?.uid ?? '';
  const { status, failed, refresh } = useChildMode(CHECK_MS);
  const registration = useRegistration(status, parentUid);

  const [codeSeen, setCodeSeen] = useState<boolean | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      isCodeUnseen().then(unseen => active && setCodeSeen(!unseen));
      refresh();
      return () => {
        active = false;
      };
    }, [refresh]),
  );

  const codeReady = status?.recoveryCodeSet === true && codeSeen === true;
  const ready = status !== null && isPhoneReady(status, codeReady);
  const known = status !== null && codeSeen !== null && registration.ready;
  // Stays open until "Continue", so the parent sees that all is done.
  const [settingUp, setSettingUp] = useState(false);
  useEffect(() => {
    if (known && !ready) {
      setSettingUp(true);
    }
  }, [known, ready]);

  if (!known || !status) {
    const problem = failed
      ? 'Could not read this phone. Please try again.'
      : registration.problem;
    return (
      <TitleScreen
        testID="give-phone"
        title="Give phone to child"
        subtitle="Shorts and screen time will count for the child you choose."
        onBack={navigation.goBack}
      >
        {problem ? (
          <>
            <FormMessage message={problem} testID="give-phone-problem" />
            <PrimaryButton
              testID="give-phone-retry"
              title="Try again"
              onPress={failed ? refresh : registration.retry}
            />
          </>
        ) : (
          <View style={styles.loading} testID="give-phone-loading">
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={styles.loadingText}>Checking this phone…</Text>
          </View>
        )}
      </TitleScreen>
    );
  }

  if (!ready || settingUp) {
    return (
      <TitleScreen
        testID="get-ready"
        title="Get this phone ready"
        subtitle="We check these before every start."
        onBack={navigation.goBack}
      >
        <PhoneSetup
          status={status}
          codeReady={codeReady}
          onSetPin={() => navigation.navigate('SetPin', { mode: 'first' })}
          onMakeCode={() =>
            navigation.navigate('RecoveryCode', { mode: 'first' })
          }
          onStartStep={step => navigation.navigate('Consent', { step })}
          onContinue={() => setSettingUp(false)}
        />
      </TitleScreen>
    );
  }

  return (
    <PickChild
      status={status}
      parentUid={parentUid}
      startWith={route.params?.childId}
      refresh={refresh}
      navigation={navigation}
    />
  );
}

type PickProps = {
  status: ChildModeStatus;
  parentUid: string;
  startWith: string | undefined;
  refresh: () => Promise<void>;
  navigation: RootScreenProps<'GivePhone'>['navigation'];
};

function PickChild({
  status,
  parentUid,
  startWith,
  refresh,
  navigation,
}: PickProps) {
  const gate = useChildModeGate();
  const { children: family, loading, error } = useFamily();
  const { apps } = useInstalledApps();
  const [picked, setPicked] = useState<string | null>(startWith ?? null);
  const [allowed, setAllowed] = useState<string[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);

  // Without internet on a first look, the phone still knows the children.
  const children = useMemo(
    () =>
      loading
        ? status.children.map(child => ({
            id: child.id,
            name: child.name,
            dailyLimit: child.dailyLimit,
            screenTimeLimit: child.screenTimeLimitMinutes,
          }))
        : family.map(({ id, name, dailyLimit, screenTimeLimit }) => ({
            id,
            name,
            dailyLimit,
            screenTimeLimit,
          })),
    [family, loading, status.children],
  );

  // The protection service uses the limits it last read: keep them the same.
  const wanted = JSON.stringify(children);
  useEffect(refreshChildren, [wanted]);

  const child =
    children.find(({ id }) => id === picked) ??
    (children.length === 1 ? children[0] : undefined);
  const childId = child?.id;

  // Also read again after "Allowed apps" closes.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setAllowed(null);
      if (childId) {
        readAllowedApps(parentUid, childId).then(
          list => active && setAllowed(list),
        );
      }
      return () => {
        active = false;
      };
    }, [parentUid, childId]),
  );

  const usedToday = (id: string) => {
    const known = status.children.find(other => other.id === id);
    return {
      seen: known?.seenToday ?? 0,
      screenTimeMs: known?.screenTimeTodayMs ?? 0,
    };
  };

  const start = async () => {
    if (!child || startingRef.current) {
      return;
    }
    setProblem(null);
    if (child.dailyLimit === 0 && child.screenTimeLimit === 0) {
      navigation.navigate('NoLimits', { childId: child.id });
      return;
    }
    startingRef.current = true;
    setStarting(true);
    try {
      const result = await startForChild(parentUid, child.id);
      if (result === 'started' || result === 'already_running') {
        gate.check();
      } else {
        setProblem(startProblem(result));
        await refresh(); // Shows the setup again if a step is missing.
      }
    } catch {
      setProblem(START_FAILED);
    }
    startingRef.current = false;
    setStarting(false);
  };

  return (
    <>
      <TitleScreen
        testID="give-phone"
        title="Give phone to child"
        subtitle="Shorts and screen time will count for the child you choose."
        onBack={navigation.goBack}
      >
        <Text style={styles.question}>Who is using this phone?</Text>
        {children.length === 0 ? (
          <Text style={styles.empty} testID="give-phone-empty">
            {loading && error
              ? error
              : loading
              ? 'Your children are still loading.'
              : 'Add your child first. They do not need a phone of their own.'}
          </Text>
        ) : (
          <View accessibilityRole="radiogroup">
            {children.map(({ id, name, ...limits }) => (
              <ChildRow
                key={id}
                childId={id}
                name={name}
                text={describeLeft(limits, usedToday(id))}
                selected={id === childId}
                onPress={() => setPicked(id)}
              />
            ))}
          </View>
        )}
        <Pressable
          testID="give-phone-add-child"
          onPress={() => setAdding(true)}
          accessibilityRole="button"
          accessibilityLabel="Add child"
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        >
          <Icon name="plus" />
          <Text style={styles.addText}>Add child</Text>
        </Pressable>

        {child && allowed ? (
          <InfoCard
            tone="lavender"
            icon="lock"
            title="Only these apps will open"
            text={describeAllowed(allowed, apps ?? [])}
            testID="allowed-apps"
          />
        ) : null}
        <SecondaryButton
          testID="choose-apps"
          title="Choose allowed apps"
          onPress={() =>
            child && navigation.navigate('AllowedApps', { childId: child.id })
          }
          disabled={!child || starting}
        />

        {status.accessibilityShortcut === 'on' ? (
          <View style={styles.shortcut}>
            <ShortcutNote shortcut="on" />
          </View>
        ) : null}
        <Text style={styles.tip}>
          Tip: turn on Do Not Disturb first, so your messages do not show up
          while your child has the phone.
        </Text>

        <View style={styles.spacer} />
        <FormMessage message={problem} testID="start-problem" />
        <PrimaryButton
          testID="start-child-mode"
          title="Start Child mode"
          onPress={start}
          disabled={!child}
          loading={starting}
        />
      </TitleScreen>
      <AddChildModal
        visible={adding}
        onClose={() => setAdding(false)}
        onAdded={setPicked}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    marginVertical: spacing.xxl,
  },
  loadingText: {
    ...typography.body,
    marginTop: spacing.sm,
  },
  question: {
    ...typography.heading,
    marginBottom: 12,
  },
  empty: {
    ...typography.body,
    marginBottom: spacing.sm,
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 14,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
  },
  pressed: {
    backgroundColor: colors.primaryLight,
  },
  addText: {
    ...typography.label,
    color: colors.primary,
    marginLeft: 12,
  },
  shortcut: {
    marginTop: 12,
  },
  tip: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.md,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
});
