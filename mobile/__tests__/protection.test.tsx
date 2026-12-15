import { act, fireEvent, screen } from '@testing-library/react-native';
import { STATUS_POLL_MS } from '../src/protection/useProtectionStatus';
import { TEST_OVERLAY_DELAY_MS } from '../src/protection/protectionActions';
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

describe('protection setup (accessibility off)', () => {
  beforeEach(async () => {
    await renderLinkedChild();
  });

  test('asks to turn on Accessibility', async () => {
    expect(await screen.findByTestId('protection-setup')).toBeOnTheScreen();
    expect(screen.getByText('Off')).toBeOnTheScreen();
  });

  test('opens Android Accessibility settings', async () => {
    await fireEvent.press(
      await screen.findByTestId('open-accessibility-button'),
    );
    expect(nativeProtection.openAccessibilitySettings).toHaveBeenCalledTimes(1);
  });

  test('explains restricted settings for apps installed from an APK', async () => {
    await fireEvent.press(await screen.findByTestId('restricted-help-link'));
    expect(screen.getByTestId('restricted-help')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('open-app-settings-button'));
    expect(nativeProtection.openAppSettings).toHaveBeenCalledTimes(1);
  });

  test('switches to "On" once Accessibility is turned on', async () => {
    await screen.findByTestId('protection-setup');
    protectionMock.set({ accessibilityEnabled: true });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('protection-on')).toBeOnTheScreen();
  });
});

describe('protection on', () => {
  beforeEach(async () => {
    protectionMock.set({ accessibilityEnabled: true });
    await renderLinkedChild();
    await screen.findByTestId('protection-on');
  });

  test('shows how many Shorts were detected, updating live', async () => {
    expect(screen.getByTestId('shorts-detected')).toHaveTextContent('0');
    protectionMock.set({ shortsDetected: 3, lastShortAtMs: Date.now() });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('shorts-detected')).toHaveTextContent('3');
    expect(screen.getByText(/Shorts detected · last at/)).toBeOnTheScreen();
  });

  test('turns test mode on', async () => {
    await fireEvent(
      screen.getByTestId('test-mode-switch'),
      'valueChange',
      true,
    );
    expect(nativeProtection.setTestMode).toHaveBeenCalledWith(true);
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('test-mode-switch')).toHaveProp('value', true);
  });

  test('queues the test cover once, even if tapped twice', async () => {
    await fireEvent.press(screen.getByTestId('test-overlay-button'));
    await fireEvent.press(screen.getByTestId('test-overlay-button'));
    expect(nativeProtection.showTestOverlay).toHaveBeenCalledTimes(1);
    expect(nativeProtection.showTestOverlay).toHaveBeenCalledWith(
      TEST_OVERLAY_DELAY_MS,
    );
    expect(screen.getByText('Open YouTube Shorts now…')).toBeOnTheScreen();

    await act(async () => {
      jest.advanceTimersByTime(TEST_OVERLAY_DELAY_MS);
    });
    expect(screen.getByText(/Show test cover in 5 seconds/)).toBeOnTheScreen();
  });

  test('resets the counter', async () => {
    protectionMock.set({ shortsDetected: 7 });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    await fireEvent.press(screen.getByTestId('reset-counter-link'));
    expect(nativeProtection.resetCounter).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('shorts-detected')).toHaveTextContent('0');
  });

  test('shows what the service last saw, for troubleshooting', async () => {
    await fireEvent.press(screen.getByTestId('details-link'));
    expect(screen.getByTestId('protection-details')).toHaveTextContent(
      'Nothing seen in YouTube yet.',
    );
    protectionMock.set({ debugInfo: 'Last scroll: reel_pager (counted: yes)' });
    await act(async () => {
      jest.advanceTimersByTime(STATUS_POLL_MS);
    });
    expect(screen.getByTestId('protection-details')).toHaveTextContent(
      'Last scroll: reel_pager (counted: yes)',
    );
  });
});
