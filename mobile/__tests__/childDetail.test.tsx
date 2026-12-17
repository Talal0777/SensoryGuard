import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { dayKey } from '../src/reports/dayKey';
import { lastDays } from '../src/reports/useDayHistory';
import {
  firestoreMock,
  renderApp,
  resetAppState,
  timestampIn,
} from '../test-utils/helpers';

const PARENT = { email: 'ayesha@example.com', displayName: 'Ayesha Khan' };
const PARENT_UID = `uid-${PARENT.email}`;
const CHILD_PATH = `families/${PARENT_UID}/children/child-1`;
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

async function seedLinkedChild(extra: Record<string, unknown> = {}) {
  await act(async () => {
    firestoreMock.seed(CHILD_PATH, {
      name: 'Ali',
      status: 'connected',
      deviceId: 'device-uid',
      deviceModel: 'Xiaomi Redmi 12',
      createdAt: timestampIn(-10 * DAY),
      pairedAt: timestampIn(-10 * DAY),
      lastSeenAt: timestampIn(-MIN),
      protectionOn: true,
      uninstallProtectionOn: true,
      ...extra,
    });
  });
}

async function openDetail() {
  await renderApp({ role: 'parent', user: PARENT });
  await fireEvent.press(await screen.findByTestId('child-card-child-1'));
  await screen.findByTestId('child-detail');
}

describe('child details', () => {
  test("shows the phone's status and today's numbers", async () => {
    await seedLinkedChild();
    await act(async () => {
      firestoreMock.seed(`${CHILD_PATH}/days/${dayKey(Date.now())}`, {
        seen: 9,
        hidden: 2,
      });
    });
    await openDetail();
    expect(screen.getByTestId('detail-name')).toHaveTextContent('Ali');
    expect(screen.getByText('Online')).toBeOnTheScreen();
    expect(screen.getByTestId('detail-seen-today')).toHaveTextContent('9');
    expect(screen.getByTestId('detail-hidden-today')).toHaveTextContent('2');
    expect(screen.getByTestId('detail-protection')).toHaveTextContent('On');
    expect(screen.getByTestId('detail-uninstall-protection')).toHaveTextContent(
      'On',
    );
  });

  test('charts the last 7 days, with zero for days without Shorts', async () => {
    await seedLinkedChild();
    const days = lastDays(dayKey(Date.now()), 7);
    await act(async () => {
      firestoreMock.seed(`${CHILD_PATH}/days/${days[0]}`, {
        seen: 5,
        hidden: 1,
      });
      firestoreMock.seed(`${CHILD_PATH}/days/${days[6]}`, {
        seen: 3,
        hidden: 0,
      });
    });
    await openDetail();
    expect(screen.getByTestId(`week-chart-${days[0]}`)).toHaveTextContent(
      /^5[A-Z][a-z]{2}$/,
    );
    expect(screen.getByTestId(`week-chart-${days[3]}`)).toHaveTextContent(
      /^0[A-Z][a-z]{2}$/,
    );
    expect(screen.getByTestId(`week-chart-${days[6]}`)).toHaveTextContent(
      '3Today',
    );
    expect(screen.getByTestId('week-chart-total')).toHaveTextContent(
      '8 this week · 1 hidden',
    );
  });

  test('lists every alert with an explanation', async () => {
    await seedLinkedChild({
      protectionOn: false,
      uninstallProtectionOn: false,
      lastSeenAt: timestampIn(-3 * DAY),
      pairedAt: timestampIn(-10 * DAY),
    });
    await openDetail();
    expect(screen.getByTestId('detail-alert-protection-off')).toBeOnTheScreen();
    expect(screen.getByTestId('detail-alert-no-contact')).toHaveTextContent(
      /No contact for 3 days/,
    );
    expect(
      screen.getByTestId('detail-alert-uninstall-protection-off'),
    ).toBeOnTheScreen();
  });
});

describe('parent controls', () => {
  test('sets a daily limit', async () => {
    await seedLinkedChild();
    await openDetail();
    await fireEvent.press(screen.getByTestId('limit-30'));
    expect(firestoreMock.get(CHILD_PATH)!.dailyLimit).toBe(30);
    expect(screen.getByTestId('limit-30')).toHaveProp('accessibilityState', {
      selected: true,
    });

    await fireEvent.press(screen.getByTestId('limit-0'));
    expect(firestoreMock.get(CHILD_PATH)!.dailyLimit).toBe(0);
  });

  test('shows how many Shorts are left under the limit', async () => {
    await seedLinkedChild({ dailyLimit: 30 });
    await act(async () => {
      firestoreMock.seed(`${CHILD_PATH}/days/${dayKey(Date.now())}`, {
        seen: 12,
        hidden: 0,
      });
    });
    await openDetail();
    expect(screen.getByTestId('detail-limit-progress')).toHaveTextContent(
      '18 of 30 Shorts left today.',
    );
  });

  test('turns demo mode on and off', async () => {
    await seedLinkedChild();
    await openDetail();
    await fireEvent(
      screen.getByTestId('demo-mode-switch'),
      'valueChange',
      true,
    );
    expect(firestoreMock.get(CHILD_PATH)!.demoMode).toBe(true);
    expect(screen.getByTestId('demo-mode-switch')).toHaveProp('value', true);
    await fireEvent(
      screen.getByTestId('demo-mode-switch'),
      'valueChange',
      false,
    );
    expect(firestoreMock.get(CHILD_PATH)!.demoMode).toBe(false);
  });

  test('explains when a change could not be saved', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    await seedLinkedChild();
    await openDetail();
    firestoreMock.failNextCommit('firestore/unavailable');
    await fireEvent.press(screen.getByTestId('limit-60'));
    expect(alertSpy).toHaveBeenLastCalledWith(
      "Couldn't save the change",
      'Check your internet connection and try again.',
    );
    expect(firestoreMock.get(CHILD_PATH)!.dailyLimit).toBeUndefined();
    alertSpy.mockRestore();
  });
});

describe('renaming', () => {
  test('renames the child', async () => {
    await seedLinkedChild();
    await openDetail();
    await fireEvent.press(screen.getByTestId('detail-rename'));
    await fireEvent.changeText(
      screen.getByTestId('rename-input'),
      '  Ali Khan ',
    );
    await fireEvent.press(screen.getByTestId('rename-save'));
    expect(firestoreMock.get(CHILD_PATH)!.name).toBe('Ali Khan');
    expect(screen.getByTestId('detail-name')).toHaveTextContent('Ali Khan');
  });

  test('does not accept an empty name', async () => {
    await seedLinkedChild();
    await openDetail();
    await fireEvent.press(screen.getByTestId('detail-rename'));
    await fireEvent.changeText(screen.getByTestId('rename-input'), '   ');
    await fireEvent.press(screen.getByTestId('rename-save'));
    expect(screen.getByTestId('rename-error')).toHaveTextContent(
      "Enter your child's name.",
    );
    expect(firestoreMock.get(CHILD_PATH)!.name).toBe('Ali');
  });
});
