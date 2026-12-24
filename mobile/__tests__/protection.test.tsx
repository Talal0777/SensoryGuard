import { act, fireEvent, screen } from '@testing-library/react-native';
import { STATUS_POLL_MS } from '../src/protection/useProtectionStatus';
import {
  firestoreMock,
  nativeProtection,
  protectionMock,
  renderApp,
  resetAppState,
  timestampIn,
} from '../test-utils/helpers';

const PARENT_UID = 'uid-ayesha@example.com';

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

/** Opens the child app on a phone that is already linked. */
async function renderLinkedChild() {
  firestoreMock.seed(`families/${PARENT_UID}/children/child-1`, {
    name: 'Ali',
    status: 'connected',
    deviceId: 'device-uid',
    deviceModel: 'Test Phone',
    createdAt: timestampIn(0),
    pairedAt: timestampIn(0),
  });
  firestoreMock.seed('devices/device-uid', {
    familyId: PARENT_UID,
    childId: 'child-1',
    childName: 'Ali',
    pairingCode: 'ABC234',
    model: 'Test Phone',
    pairedAt: timestampIn(0),
  });
  await renderApp({ role: 'child' });
  await screen.findByTestId('child-linked');
}

describe('setup: protection off', () => {
  beforeEach(async () => {
    await renderLinkedChild();
  });

  test('shows the three setup steps, none done yet', async () => {
    expect(await screen.findByTestId('protection-setup')).toBeOnTheScreen();
    expect(screen.getByText('0 of 3 done')).toBeOnTheScreen();
    expect(screen.getByTestId('step-protection')).toBeOnTheScreen();
    expect(screen.getByTestId('step-usage')).toBeOnTheScreen();
    expect(screen.getByTestId('step-uninstall')).toBeOnTheScreen();
    expect(screen.queryByTestId('protection-on')).toBeNull();
  });

  test('explains protection and opens Accessibility settings only after Agree', async () => {
    await fireEvent.press(
      await screen.findByTestId('open-accessibility-button'),
    );
    expect(await screen.findByTestId('consent')).toHaveTextContent(
      /AccessibilityService API.*even when SensoryGuard is closed.*Which app is open/,
    );
    expect(nativeProtection.openAccessibilitySettings).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('consent-agree'));
    expect(nativeProtection.openAccessibilitySettings).toHaveBeenCalledTimes(1);
  });

  test.each(['consent-decline', 'header-back'])(
    'leaving with %s is not consent, and the step can be tried again',
    async button => {
      await fireEvent.press(
        await screen.findByTestId('open-accessibility-button'),
      );
      await fireEvent.press(await screen.findByTestId(button));
      expect(await screen.findByTestId('protection-setup')).toBeOnTheScreen();
      expect(screen.queryByTestId('consent')).toBeNull();
      expect(nativeProtection.openAccessibilitySettings).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByTestId('open-accessibility-button'));
      expect(await screen.findByTestId('consent')).toBeOnTheScreen();
    },
  );

  test('uninstall protection waits until protection is on', async () => {
    await fireEvent.press(await screen.findByTestId('enable-uninstall-button'));
    expect(nativeProtection.enableUninstallProtection).not.toHaveBeenCalled();
  });

  test('explains restricted settings for apps installed from an APK', async () => {
    await fireEvent.press(await screen.findByTestId('restricted-help-link'));
    expect(screen.getByTestId('restricted-help')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('open-app-settings-button'));
    expect(nativeProtection.openAppSettings).toHaveBeenCalledTimes(1);
  });

  test('explains screen time and opens Usage access settings only after Agree', async () => {
    await fireEvent.press(
      await screen.findByTestId('open-usage-access-button'),
    );
    expect(await screen.findByTestId('consent')).toHaveTextContent(
      /Usage access.*most-used apps/,
    );
    expect(nativeProtection.openUsageAccessSettings).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('consent-agree'));
    expect(nativeProtection.openUsageAccessSettings).toHaveBeenCalledTimes(1);
  });

  test('moves on once Accessibility is turned on', async () => {
    await screen.findByTestId('protection-setup');
    protectionMock.set({ accessibilityEnabled: true });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByText('1 of 3 done')).toBeOnTheScreen();
    expect(screen.getByTestId('step-protection-done')).toBeOnTheScreen();
    expect(screen.getByTestId('protection-on')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('enable-uninstall-button'));
    expect(await screen.findByTestId('consent')).toHaveTextContent(
      /device admin app/,
    );
    expect(nativeProtection.enableUninstallProtection).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('consent-agree'));
    expect(nativeProtection.enableUninstallProtection).toHaveBeenCalledTimes(1);
  });
});

describe('protection fully set up', () => {
  beforeEach(async () => {
    protectionMock.set({
      accessibilityEnabled: true,
      usageAccessEnabled: true,
      uninstallProtectionEnabled: true,
    });
    await renderLinkedChild();
    await screen.findByTestId('protection-on');
  });

  test('hides the setup steps', () => {
    expect(screen.queryByTestId('protection-setup')).toBeNull();
  });

  test("shows today's Shorts, updating live", async () => {
    expect(screen.getByTestId('seen-today')).toHaveTextContent('0');
    protectionMock.set({ seenToday: 12, hiddenToday: 3 });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('seen-today')).toHaveTextContent('12');
    expect(screen.getByTestId('hidden-today')).toHaveTextContent('3');
  });

  test("shows the parent's daily limit and what is left", async () => {
    protectionMock.set({ dailyLimit: 30, seenToday: 12 });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('daily-limit-note')).toHaveTextContent(
      'Daily limit: 30 Shorts. 18 left today.',
    );

    protectionMock.set({ seenToday: 31 });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('daily-limit-note')).toHaveTextContent(
      /Daily limit of 30 Shorts reached/,
    );
  });

  test("shows today's screen time and the parent's limit", async () => {
    protectionMock.set({ screenTimeTodayMs: 75 * 60000 });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('screen-time-note')).toHaveTextContent(
      'Screen time today: 1 h 15 min.',
    );

    protectionMock.set({ screenTimeLimitMinutes: 120 });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('screen-time-note')).toHaveTextContent(
      'Screen time today: 1 h 15 min of 2 h.',
    );
  });

  test('says when the parent turned on demo mode', async () => {
    expect(screen.queryByTestId('demo-mode-note')).toBeNull();
    protectionMock.set({ demoMode: true });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('demo-mode-note')).toBeOnTheScreen();
  });

  test('has no controls the child could change', () => {
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText(/test/i)).toBeNull();
  });
});
