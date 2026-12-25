import { act, screen } from '@testing-library/react-native';
import { dayKey } from '../src/reports/dayKey';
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

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

/** A child linked to a phone, with optional protection status. */
async function seedLinkedChild(extra: Record<string, unknown> = {}) {
  await act(async () => {
    firestoreMock.seed(CHILD_PATH, {
      name: 'Ali',
      status: 'connected',
      deviceId: 'device-uid',
      deviceModel: 'Xiaomi Redmi 12',
      createdAt: timestampIn(-60 * MIN),
      pairedAt: timestampIn(-60 * MIN),
      lastSeenAt: timestampIn(-MIN),
      ...extra,
    });
  });
}

async function seedToday(seen: number, hidden: number) {
  await act(async () => {
    firestoreMock.seed(`${CHILD_PATH}/days/${dayKey(Date.now())}`, {
      seen,
      hidden,
      updatedAt: timestampIn(0),
    });
  });
}

async function expectCounts(seen: string, hidden: string) {
  expect(await screen.findByTestId('home-seen')).toHaveTextContent(seen);
  expect(screen.getByTestId('home-hidden')).toHaveTextContent(hidden);
}

describe('parent: daily Shorts counts', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test("shows today's counts from the child's phone", async () => {
    await seedLinkedChild();
    await seedToday(14, 2);
    await expectCounts('14', '2');
  });

  test('shows zero when there are no Shorts yet today', async () => {
    await seedLinkedChild();
    await expectCounts('0', '0');
  });

  test('updates live as the phone reports more', async () => {
    await seedLinkedChild();
    await seedToday(1, 0);
    await expectCounts('1', '0');
    await seedToday(2, 1);
    await expectCounts('2', '1');
  });

  test("ignores other days' counts", async () => {
    await seedLinkedChild();
    await act(async () => {
      firestoreMock.seed(`${CHILD_PATH}/days/2000-01-01`, {
        seen: 99,
        hidden: 9,
      });
    });
    await expectCounts('0', '0');
  });

  test('a child waiting to be linked shows no counts', async () => {
    await act(async () => {
      firestoreMock.seed(CHILD_PATH, {
        name: 'Ali',
        status: 'waiting',
        deviceId: null,
        deviceModel: null,
        createdAt: timestampIn(0),
        pairedAt: null,
      });
    });
    expect(await screen.findByText('Waiting to link')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-seen')).toBeNull();
  });
});

describe('parent: protection turned off', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test('warns when the child switched protection off, with the time', async () => {
    await seedLinkedChild({
      protectionOn: false,
      protectionChangedAt: timestampIn(-5 * MIN),
    });
    const warning = await screen.findByTestId('home-alert');
    expect(warning).toHaveTextContent('Protection turned off 5 min ago');
  });

  test('warns even without a time', async () => {
    await seedLinkedChild({ protectionOn: false });
    expect(await screen.findByTestId('home-alert')).toHaveTextContent(
      /Protection is turned off/,
    );
  });

  test('no warning while protection is on or not reported yet', async () => {
    await seedLinkedChild({ protectionOn: true });
    await screen.findByText('Online');
    expect(screen.queryByTestId('home-alert')).toBeNull();

    await seedLinkedChild({});
    expect(screen.queryByTestId('home-alert')).toBeNull();
  });

  test('the warning goes away when protection is switched back on', async () => {
    await seedLinkedChild({ protectionOn: false });
    await screen.findByTestId('home-alert');
    await seedLinkedChild({
      protectionOn: true,
      protectionChangedAt: timestampIn(0),
    });
    expect(screen.queryByTestId('home-alert')).toBeNull();
  });
});

describe('formatting', () => {
  test('dayKey uses the local date with leading zeros', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 11, 17, 0, 1).getTime())).toBe('2026-12-17');
  });
});
