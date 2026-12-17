import { act, screen } from '@testing-library/react-native';
import { formatTodayCounts } from '../src/parent/components/ChildCard';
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

describe('parent: daily Shorts counts', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test("shows today's counts from the child's phone", async () => {
    await seedLinkedChild();
    await seedToday(14, 2);
    expect(await screen.findByTestId('child-today-child-1')).toHaveTextContent(
      'Today: 14 Shorts · 2 hidden',
    );
  });

  test('says so when there are no Shorts yet today', async () => {
    await seedLinkedChild();
    expect(await screen.findByTestId('child-today-child-1')).toHaveTextContent(
      'Today: no Shorts yet',
    );
  });

  test('updates live as the phone reports more', async () => {
    await seedLinkedChild();
    await seedToday(1, 0);
    expect(await screen.findByTestId('child-today-child-1')).toHaveTextContent(
      'Today: 1 Short · 0 hidden',
    );
    await seedToday(2, 1);
    expect(screen.getByTestId('child-today-child-1')).toHaveTextContent(
      'Today: 2 Shorts · 1 hidden',
    );
  });

  test("ignores other days' counts", async () => {
    await seedLinkedChild();
    await act(async () => {
      firestoreMock.seed(`${CHILD_PATH}/days/2000-01-01`, {
        seen: 99,
        hidden: 9,
      });
    });
    expect(await screen.findByTestId('child-today-child-1')).toHaveTextContent(
      'Today: no Shorts yet',
    );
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
    expect(screen.queryByTestId('child-today-child-1')).toBeNull();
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
    const warning = await screen.findByTestId('child-alert-child-1');
    expect(warning).toHaveTextContent('Protection turned off 5 min ago');
  });

  test('warns even without a time', async () => {
    await seedLinkedChild({ protectionOn: false });
    expect(await screen.findByTestId('child-alert-child-1')).toHaveTextContent(
      /Protection is turned off/,
    );
  });

  test('no warning while protection is on or not reported yet', async () => {
    await seedLinkedChild({ protectionOn: true });
    await screen.findByText('Online');
    expect(screen.queryByTestId('child-alert-child-1')).toBeNull();

    await seedLinkedChild({});
    expect(screen.queryByTestId('child-alert-child-1')).toBeNull();
  });

  test('the warning goes away when protection is switched back on', async () => {
    await seedLinkedChild({ protectionOn: false });
    await screen.findByTestId('child-alert-child-1');
    await seedLinkedChild({
      protectionOn: true,
      protectionChangedAt: timestampIn(0),
    });
    expect(screen.queryByTestId('child-alert-child-1')).toBeNull();
  });
});

describe('formatting', () => {
  test.each([
    [{ seen: 0, hidden: 0 }, 'Today: no Shorts yet'],
    [{ seen: 1, hidden: 0 }, 'Today: 1 Short · 0 hidden'],
    [{ seen: 14, hidden: 2 }, 'Today: 14 Shorts · 2 hidden'],
  ])('%j → %s', (counts, text) => {
    expect(formatTodayCounts(counts)).toBe(text);
  });

  test('dayKey uses the local date with leading zeros', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 11, 17, 0, 1).getTime())).toBe('2026-12-17');
  });
});
