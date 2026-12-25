import { BackHandler } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  firestoreMock,
  protectionMock,
  renderApp,
  resetAppState,
  timestampIn,
} from '../test-utils/helpers';

const PARENT = { email: 'ayesha@example.com', displayName: 'Ayesha Khan' };
const FAMILY = `families/uid-${PARENT.email}/children`;
const HOUR = 60 * 60 * 1000;

type BackHandlerFn = () => boolean | null | undefined;

/** Listeners for Android's back button that are active now, oldest first. */
let backListeners: BackHandlerFn[] = [];

beforeEach(async () => {
  jest.useFakeTimers();
  backListeners = [];
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_event, handler) => {
      const listener = handler as BackHandlerFn;
      backListeners.push(listener);
      return {
        remove: () => {
          backListeners = backListeners.filter(item => item !== listener);
        },
      };
    });
  await resetAppState();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** Presses Android's back. Returns false when the app would close. */
async function pressAndroidBack(): Promise<boolean> {
  let handled = false;
  await act(async () => {
    // Like Android: the newest listener runs first, until one returns true.
    handled = [...backListeners]
      .reverse()
      .some(listener => listener() === true);
  });
  return handled;
}

function seedChild(id: string, extra: Record<string, unknown> = {}) {
  firestoreMock.seed(`${FAMILY}/${id}`, {
    name: 'Ali',
    status: 'connected',
    deviceId: 'device-uid',
    deviceModel: 'Phone',
    createdAt: timestampIn(-HOUR),
    pairedAt: timestampIn(-HOUR),
    lastSeenAt: timestampIn(-60 * 1000),
    protectionOn: true,
    uninstallProtectionOn: true,
    usageAccessOn: true,
    ...extra,
  });
}

/** Taps `from`, expects `to`, goes back and expects `home` again. */
async function visit(from: string, to: string, home: string) {
  await fireEvent.press(screen.getByTestId(from));
  expect(await screen.findByTestId(to)).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('header-back'));
  expect(await screen.findByTestId(home)).toBeOnTheScreen();
  expect(screen.queryByTestId(to)).toBeNull();
}

describe('parent routes', () => {
  test('every page opened from the tabs goes back to the same tab', async () => {
    seedChild('c1', { protectionOn: false });
    await renderApp({ role: 'parent', user: PARENT });
    await screen.findByTestId('child-switcher');

    await visit('tile-shorts-limit', 'limits', 'parent-home');
    await visit('tile-screen-limit', 'limits', 'parent-home');
    await visit('tile-demo', 'limits', 'parent-home');
    await visit('tile-protection', 'child-detail', 'parent-home');

    await fireEvent.press(screen.getByTestId('tab-reports'));
    await screen.findByTestId('reports');
    await visit('change-limit', 'limits', 'reports');

    await fireEvent.press(screen.getByTestId('tab-settings'));
    await screen.findByTestId('settings');
    await visit('account-row', 'info-account', 'settings');
    await visit('privacy-row', 'info-privacy', 'settings');
    await visit('about-row', 'info-about', 'settings');
  });

  test('a child that is not linked opens its code from every place', async () => {
    seedChild('c1', { status: 'waiting', deviceId: null });
    await renderApp({ role: 'parent', user: PARENT });
    await screen.findByTestId('child-switcher');
    await visit('show-code-button', 'add-child-code', 'parent-home');
    for (const tab of ['reports', 'alerts']) {
      await fireEvent.press(screen.getByTestId(`tab-${tab}`));
      await screen.findByTestId(tab);
      await visit('show-code-button', 'add-child-code', tab);
    }
    await fireEvent.press(screen.getByTestId('tab-home'));
    await visit('child-details-row', 'child-detail', 'parent-home');
  });

  test("Android's back returns to Home first, then leaves the app", async () => {
    seedChild('c1');
    await renderApp({ role: 'parent', user: PARENT });
    await screen.findByTestId('child-switcher');
    await fireEvent.press(screen.getByTestId('tab-reports'));
    await fireEvent.press(await screen.findByTestId('tab-settings'));
    await fireEvent.press(await screen.findByTestId('privacy-row'));
    await screen.findByTestId('info-privacy');

    expect(await pressAndroidBack()).toBe(true);
    expect(await screen.findByTestId('settings')).toBeOnTheScreen();
    expect(await pressAndroidBack()).toBe(true);
    expect(await screen.findByTestId('parent-home')).toBeOnTheScreen();
    expect(await pressAndroidBack()).toBe(false);
  });

  test('a fast double tap opens a page only once', async () => {
    seedChild('c1');
    await renderApp({ role: 'parent', user: PARENT });
    const tile = await screen.findByTestId('tile-protection');
    await fireEvent.press(tile);
    await fireEvent.press(tile);
    await screen.findByTestId('child-detail');
    await fireEvent.press(screen.getByTestId('header-back'));
    expect(screen.queryByTestId('child-detail')).toBeNull();
  });

  test('the child list closes after switching to a child without a phone', async () => {
    seedChild('c1');
    seedChild('c2', { name: 'Sara', status: 'waiting', deviceId: null });
    await renderApp({ role: 'parent', user: PARENT });
    await fireEvent.press(await screen.findByTestId('child-switcher'));
    await fireEvent.press(
      screen.getByTestId(
        screen.queryByText("Ali's phone")
          ? 'child-option-c2'
          : 'child-option-c1',
      ),
    );
    expect(screen.queryByTestId('child-list')).toBeNull();
  });
});

describe('child routes', () => {
  test('consent for every step goes back without agreeing', async () => {
    seedChild('c1');
    firestoreMock.seed('devices/device-uid', {
      familyId: `uid-${PARENT.email}`,
      childId: 'c1',
      childName: 'Ali',
      pairingCode: 'ABC234',
      model: 'Phone',
    });
    protectionMock.set({ accessibilityEnabled: true });
    await renderApp({ role: 'child' });
    await screen.findByTestId('child-linked');
    await screen.findByTestId('protection-setup');
    await visit('open-usage-access-button', 'consent', 'child-linked');
    await visit('enable-uninstall-button', 'consent', 'child-linked');
  });

  test('the scanner can be cancelled', async () => {
    await renderApp({ role: 'child' });
    await fireEvent.press(await screen.findByTestId('scan-qr-button'));
    await screen.findByTestId('scan-screen');
    expect(await pressAndroidBack()).toBe(true);
    expect(await screen.findByTestId('child-link')).toBeOnTheScreen();
  });
});
