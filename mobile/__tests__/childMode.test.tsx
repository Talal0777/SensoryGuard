import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { logOut } from '../src/auth/authService';
import { deleteAccount } from '../src/auth/accountService';
import { registerThisPhone } from '../src/childMode/sharedPhone';
import NativeProtection, {
  type ChildModeStatus,
  type Spec,
} from '../src/native/NativeProtection';
import { PASSWORD, SHARED_PHONE_CODE } from '../test-utils/fakeSupabase';
import {
  nativeProtection,
  PARENT,
  protectionMock,
  renderApp,
  resetAppState,
  supabaseMock,
} from '../test-utils/helpers';

// Node's own modules: React Native's types do not know them.
declare const __dirname: string;
const { readdirSync, readFileSync } = jest.requireActual('fs');
const { join } = jest.requireActual('path');

const MAIN = join(__dirname, '../android/app/src/main');
const KOTLIN = join(MAIN, 'java/com/sensoryguard/protection');
const read = (...path: string[]): string => readFileSync(join(...path), 'utf8');

const REMOVE = 'rpc/remove_shared_phone';
const ISSUE = 'rpc/issue_shared_phone_code';
const profile = {
  uid: `uid-${PARENT.email}`,
  email: PARENT.email,
  displayName: PARENT.displayName,
  signInMethod: 'password' as const,
};

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('registering the parent’s own phone', () => {
  test('hands the one-time code to the service, and nothing of the login', async () => {
    await supabaseMock.signIn(PARENT.email);
    await registerThisPhone('parent-1');
    expect(nativeProtection.registerSharedPhone.mock.calls).toEqual([
      [SHARED_PHONE_CODE, 'parent-1'],
    ]);
    const status = await NativeProtection!.getChildMode();
    expect(status).toMatchObject({ registered: true, parentId: 'parent-1' });
  });

  test('a phone that is linked to a child is refused', async () => {
    await supabaseMock.signIn(PARENT.email);
    protectionMock.setLink({ childId: 'child-1', childName: 'Ali' });
    await expect(registerThisPhone('parent-1')).rejects.toMatchObject({
      code: 'already_linked',
    });
  });

  test('without a code from the database the service is not asked', async () => {
    await expect(registerThisPhone('parent-1')).rejects.toBeTruthy();
    expect(supabaseMock.calls(ISSUE)).toHaveLength(1);
    expect(nativeProtection.registerSharedPhone).not.toHaveBeenCalled();
  });
});

describe('logging out on a parent’s phone', () => {
  test('ends child mode on the phone and removes it from the account', async () => {
    await supabaseMock.signIn(PARENT.email);
    protectionMock.setChildMode({ registered: true });
    await logOut();
    expect(supabaseMock.calls(REMOVE).map(call => call.body)).toEqual([
      { p_phone_id: 'shared-phone-1' },
    ]);
    expect((await NativeProtection!.getChildMode()).registered).toBe(false);
    expect(supabaseMock.calls('/logout?scope=local')).toHaveLength(1);
  });

  test('works without internet', async () => {
    await supabaseMock.signIn(PARENT.email);
    protectionMock.setChildMode({ registered: true });
    supabaseMock.setOffline(true);
    await expect(logOut()).resolves.toBeUndefined();
    expect((await NativeProtection!.getChildMode()).registered).toBe(false);
  });

  test('a phone that is not shared is left alone', async () => {
    await supabaseMock.signIn(PARENT.email);
    await logOut();
    expect(supabaseMock.calls(REMOVE)).toHaveLength(0);
  });
});

describe('while a child has the phone', () => {
  const press = async (testID: string, button: string) => {
    const alert = jest.spyOn(Alert, 'alert');
    await fireEvent.press(await screen.findByTestId(testID));
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    await act(async () => {
      buttons.find(({ text }) => text === button)?.onPress?.();
    });
    return alert;
  };

  test('logging out is refused, and says why', async () => {
    await renderApp({ role: 'parent', user: PARENT });
    await fireEvent.press(await screen.findByTestId('tab-settings'));
    // The screens close at once when it starts; this is the last moment before.
    nativeProtection.endSharing.mockResolvedValueOnce({
      status: 'child_mode_running',
      phoneId: '',
    });
    const alert = await press('logout-button', 'Log out');
    expect(alert).toHaveBeenLastCalledWith(
      "Couldn't log out",
      'This phone is in Child mode. Stop Child mode first.',
    );
    expect(screen.getByTestId('settings')).toBeOnTheScreen();
    expect(supabaseMock.calls('/logout')).toHaveLength(0);
  });

  test('no part of the app can log out', async () => {
    await supabaseMock.signIn(PARENT.email);
    protectionMock.setChildMode({ registered: true, running: true });
    await expect(logOut()).rejects.toMatchObject({
      code: 'child_mode_running',
    });
    expect(supabaseMock.calls('/logout')).toHaveLength(0);
  });

  test('deleting the account is refused before anything happens', async () => {
    await supabaseMock.signIn(PARENT.email);
    protectionMock.setChildMode({ registered: true, running: true });
    await expect(deleteAccount(profile, PASSWORD)).rejects.toMatchObject({
      code: 'child_mode_running',
    });
    expect(supabaseMock.calls('rpc/delete_my_account')).toHaveLength(0);
  });
});

describe('the bridge to the service', () => {
  test('tells about changes until the listener is removed', () => {
    const listener = jest.fn();
    const subscription = NativeProtection!.onChildModeChanged(listener);
    protectionMock.setChildMode({ registered: true });
    expect(listener).toHaveBeenCalledTimes(1);
    subscription.remove();
    protectionMock.setChildMode({ registered: false });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test('every function and field in the types exists in Kotlin', async () => {
    const kotlin = read(KOTLIN, 'ProtectionModule.kt');
    const functions: (keyof Spec)[] = [
      'isChildModeOn',
      'setScreenshotsBlocked',
      'checkChildModePin',
      'getChildMode',
      'getInstalledApps',
      'registerSharedPhone',
      'refreshSharedPhone',
      'endSharing',
      'setChildModePin',
      'createRecoveryCode',
      'startChildMode',
      'stopWithPin',
      'stopWithRecoveryCode',
      'beginPasswordTry',
      'finishPasswordTry',
      'takeOpenRequest',
      'addQuickSettingsButton',
      'openNotificationSettings',
    ];
    functions.forEach(name =>
      expect(kotlin).toContain(`override fun ${name}(`),
    );
    const status: ChildModeStatus = await NativeProtection!.getChildMode();
    Object.keys(status).forEach(field =>
      expect(kotlin).toMatch(new RegExp(`put\\w+\\(\\s*"${field}"`)),
    );
  });

  test('every answer in Kotlin is in the types', () => {
    const types = read(__dirname, '../src/native/NativeProtection.ts');
    const childMode = read(KOTLIN, 'childmode/ChildMode.kt');
    const answers = [...childMode.matchAll(/(?:->|return) "(\w+)"/g)];
    expect(answers.length).toBeGreaterThanOrEqual(11);
    answers.forEach(([, answer]) => expect(types).toContain(`'${answer}'`));
  });
});

describe('the Android project', () => {
  const manifest = read(MAIN, 'AndroidManifest.xml');

  test('does not ask to see all apps or to draw over other apps', () => {
    expect(manifest).not.toContain('QUERY_ALL_PACKAGES');
    expect(manifest).not.toContain('SYSTEM_ALERT_WINDOW');
  });

  test('only Android itself can use the quick settings button', () => {
    const tile = manifest.split('.protection.childmode.ChildModeTile"')[1];
    expect(tile.split('</service>')[0]).toContain(
      'android:permission="android.permission.BIND_QUICK_SETTINGS_TILE"',
    );
    // It opens a screen; it cannot start or stop anything.
    expect(read(KOTLIN, 'childmode/ChildModeTile.kt')).not.toMatch(
      /ChildMode\.(start|stop)/,
    );
  });

  test('copies nothing to a backup or a new phone', () => {
    expect(manifest).toContain('android:allowBackup="false"');
    const rules = read(MAIN, 'res/xml/sensoryguard_data_extraction.xml');
    ['cloud-backup', 'device-transfer'].forEach(part => {
      const section = rules.split(`<${part}>`)[1].split(`</${part}>`)[0];
      ['root', 'file', 'database', 'sharedpref', 'external'].forEach(domain =>
        expect(section).toContain(`<exclude domain="${domain}" />`),
      );
    });
  });

  test('a linked phone asks for the same events as the settings file', () => {
    const settings = read(MAIN, 'res/xml/sensoryguard_accessibility.xml');
    const service = read(KOTLIN, 'ShortsAccessibilityService.kt');
    const inSettings = settings
      .match(/accessibilityEventTypes="([^"]+)"/)![1]
      .split('|')
      .map(name => name.replace(/([A-Z])/g, '_$1').toUpperCase())
      .sort();
    const inService = [
      ...service
        .split('LINKED_EVENTS =')[1]
        .split('\n\n')[0]
        .matchAll(/AccessibilityEvent\.(\w+)/g),
    ]
      .map(([, name]) => name)
      .sort();
    expect(inService).toEqual(inSettings);
    expect(settings).toContain('accessibilityFlags="flagReportViewIds"');
  });

  test('never writes codes or PINs to the log', () => {
    readdirSync(join(KOTLIN, 'childmode')).forEach((file: string) =>
      expect(read(KOTLIN, 'childmode', file)).not.toMatch(
        /\bLog\.|println|printStackTrace/,
      ),
    );
  });
});
