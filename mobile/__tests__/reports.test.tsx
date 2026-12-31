import { screen } from '@testing-library/react-native';
import { dayKey } from '../src/reports/dayKey';
import {
  PARENT,
  renderApp,
  resetAppState,
  seedChild,
  seedDay,
} from '../test-utils/helpers';

const MIN = 60 * 1000;

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

async function expectCounts(seen: string, hidden: string) {
  expect(await screen.findByTestId('home-seen')).toHaveTextContent(seen);
  expect(screen.getByTestId('home-hidden')).toHaveTextContent(hidden);
}

describe('parent: daily Shorts counts', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test("shows today's counts from the child's phone", async () => {
    await seedChild();
    await seedDay({ seen: 14, hidden: 2 });
    await expectCounts('14', '2');
  });

  test('shows zero when there are no Shorts yet today', async () => {
    await seedChild();
    await expectCounts('0', '0');
  });

  test('updates live as the phone reports more', async () => {
    await seedChild();
    await seedDay({ seen: 1, hidden: 0 });
    await expectCounts('1', '0');
    await seedDay({ seen: 2, hidden: 1 });
    await expectCounts('2', '1');
  });

  test("ignores other days' counts", async () => {
    await seedChild();
    await seedDay({ seen: 99, hidden: 9 }, { day: '2000-01-01' });
    await expectCounts('0', '0');
  });

  test('a child waiting to be linked shows no counts', async () => {
    await seedChild({ linked: false });
    expect(await screen.findByText('Waiting to link')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-seen')).toBeNull();
  });
});

describe('parent: protection turned off', () => {
  beforeEach(async () => {
    await renderApp({ role: 'parent', user: PARENT });
  });

  test('warns when the child switched protection off, with the time', async () => {
    await seedChild({
      protectionOn: false,
      protectionChangedAgoMs: 5.5 * MIN,
    });
    const warning = await screen.findByTestId('home-alert');
    expect(warning).toHaveTextContent('Protection turned off 5 min ago');
  });

  test('warns even without a time', async () => {
    await seedChild({ protectionOn: false });
    expect(await screen.findByTestId('home-alert')).toHaveTextContent(
      /Protection is turned off/,
    );
  });

  test('no warning while protection is on or not reported yet', async () => {
    await seedChild({ protectionOn: true });
    await screen.findByText('Online');
    expect(screen.queryByTestId('home-alert')).toBeNull();

    await seedChild();
    expect(screen.queryByTestId('home-alert')).toBeNull();
  });

  test('the warning goes away when protection is switched back on', async () => {
    await seedChild({ protectionOn: false });
    await screen.findByTestId('home-alert');
    await seedChild({
      protectionOn: true,
      protectionChangedAgoMs: 0,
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
