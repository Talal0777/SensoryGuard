import { act, fireEvent, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import { REFRESH_MS, RETRY_MS } from '../src/family/FamilyStore';
import {
  announceChange,
  liveMock,
  PARENT,
  renderApp,
  resetAppState,
  savedChild,
  seedChild,
  seedDay,
  supabaseMock,
} from '../test-utils/helpers';

const READ = 'GET /rest/v1/children';
const CACHE = '@sensoryguard/family';
const HOUR = 60 * 60 * 1000;

const reads = () => supabaseMock.calls(READ).length;
const wait = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

let appState: (state: AppStateStatus) => Promise<void>;

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) } as never;
    });
  appState = state =>
    act(async () => {
      listeners.forEach(listener => listener(state));
    });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const openHome = () => renderApp({ role: 'parent', user: PARENT });

test('reads everything for all screens in one request', async () => {
  await seedChild({ id: 'c1' });
  await seedChild({ id: 'c2', name: 'Sara' });
  await openHome();
  await screen.findByTestId('home-seen');
  expect(reads()).toBe(1);

  await fireEvent.press(screen.getByTestId('tab-reports'));
  await fireEvent.press(await screen.findByTestId('tab-alerts'));
  await fireEvent.press(await screen.findByTestId('tab-home'));
  await fireEvent.press(await screen.findByTestId('tile-shorts-limit'));
  await screen.findByTestId('limits');
  expect(reads()).toBe(1);
});

test('several announced changes are read with one request', async () => {
  await seedChild();
  await openHome();
  const before = reads();
  await act(async () => {
    liveMock.announce();
    liveMock.announce();
    liveMock.announce();
    await jest.advanceTimersByTimeAsync(1000);
  });
  expect(reads()).toBe(before + 1);
});

test('refreshes every minute, never faster by itself', async () => {
  await seedChild();
  await openHome();
  const before = reads();
  await wait(REFRESH_MS * 5);
  expect(reads()).toBe(before + 5);
});

test('reads again after the live connection was lost and came back', async () => {
  await seedChild();
  await openHome();
  await seedDayQuietly(7);
  await act(async () => {
    liveMock.reconnect();
    await jest.advanceTimersByTimeAsync(1000);
  });
  expect(screen.getByTestId('home-seen')).toHaveTextContent('7');
});

/** Changes the database without announcing it. */
async function seedDayQuietly(seen: number) {
  const announce = jest
    .spyOn(liveMock, 'announce')
    .mockImplementation(() => undefined);
  await seedDay({ seen });
  announce.mockRestore();
}

test('is quiet in the background and up to date on return', async () => {
  await seedChild();
  await openHome();
  expect(liveMock.listeners()).toBe(1);
  await appState('background');
  expect(liveMock.listeners()).toBe(0);
  const before = reads();
  await seedDay({ seen: 5 });
  await wait(10 * REFRESH_MS);
  expect(reads()).toBe(before);

  await appState('active');
  expect(liveMock.listeners()).toBe(1);
  expect(reads()).toBe(before + 1);
  expect(await screen.findByTestId('home-seen')).toHaveTextContent('5');
});

test("today's count starts again at midnight", async () => {
  jest.setSystemTime(new Date().setHours(23, 50, 0, 0));
  await seedChild();
  await seedDay({ seen: 3 });
  await openHome();
  expect(await screen.findByTestId('home-seen')).toHaveTextContent('3');
  await wait(11 * 60 * 1000);
  expect(screen.getByTestId('home-seen')).toHaveTextContent('0');
});

describe('what was saved on the phone', () => {
  /** Opens the app once, so it saves the family, and closes it. */
  async function openOnce() {
    await seedChild({ lastSeenAgoMs: 0 });
    await seedDay({ seen: 3 });
    await openHome();
    await screen.findByTestId('home-seen');
    await screen.unmount();
  }

  test('shows at once, before the server has answered', async () => {
    await openOnce();
    jest.setSystemTime(Date.now() + HOUR);
    let answer!: () => void;
    const { fetch } = globalThis;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      await new Promise<void>(resolve => {
        answer = resolve;
      });
      return fetch(...args);
    }) as typeof fetch;

    await renderApp({ role: 'parent' });
    expect(await screen.findByTestId('home-seen')).toHaveTextContent('3');
    // Not "Offline": it is not known yet.
    expect(screen.getByText('Online')).toBeOnTheScreen();

    globalThis.fetch = fetch;
    await act(async () => answer());
    expect(await screen.findByText('Offline')).toBeOnTheScreen();
  });

  test('stays on screen without internet, with a message', async () => {
    await openOnce();
    supabaseMock.setOffline(true);
    await renderApp({ role: 'parent' });
    expect(await screen.findByTestId('home-seen')).toHaveTextContent('3');
    await wait(RETRY_MS);
    expect(screen.getByTestId('children-error')).toHaveTextContent(
      /Couldn't update/,
    );

    supabaseMock.setOffline(false);
    await wait(RETRY_MS);
    expect(screen.queryByTestId('children-error')).toBeNull();
  });

  test('is never shown to another parent, and goes at log out', async () => {
    await openOnce();
    expect(await AsyncStorage.getItem(CACHE)).toContain('Ali');
    await renderApp({ role: 'parent', user: { email: 'other@example.com' } });
    expect(await screen.findByTestId('children-empty')).toBeOnTheScreen();
    await screen.unmount();

    await AsyncStorage.removeItem('@sensoryguard/parent-session');
    await AsyncStorage.setItem(CACHE, '{"old":"Ali"}');
    await renderApp({ role: 'parent' });
    await screen.findByTestId('login-screen');
    expect(await AsyncStorage.getItem(CACHE)).toBeNull();
  });
});

test('without internet and nothing saved, it says so and recovers', async () => {
  await seedChild();
  await supabaseMock.signIn(PARENT.email);
  supabaseMock.setOffline(true);
  await renderApp({ role: 'parent' });
  expect(await screen.findByTestId('children-error')).toHaveTextContent(
    /Couldn't load your children/,
  );
  supabaseMock.setOffline(false);
  await wait(RETRY_MS);
  expect(screen.getByTestId('home-seen')).toBeOnTheScreen();
  expect(screen.queryByTestId('children-error')).toBeNull();
});

describe('changing a limit', () => {
  beforeEach(async () => {
    await seedChild();
    await openHome();
    await fireEvent.press(await screen.findByTestId('tile-shorts-limit'));
    await screen.findByTestId('limits');
  });

  const expectChosen = (testID: string) =>
    expect(screen.getByTestId(testID)).toHaveProp('accessibilityState', {
      selected: true,
    });

  /** Holds every request until release() is called. */
  function holdRequests() {
    const { fetch } = globalThis;
    const waiting: (() => void)[] = [];
    let holding = true;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      if (holding) {
        await new Promise<void>(resolve => {
          waiting.push(resolve);
        });
      }
      return fetch(...args);
    }) as typeof fetch;
    return async () => {
      holding = false;
      await act(async () => {
        waiting.forEach(resolve => resolve());
        await jest.advanceTimersByTimeAsync(1000);
      });
    };
  }

  test('shows at once, before it is saved', async () => {
    const release = holdRequests();
    await fireEvent.press(screen.getByTestId('limit-30'));
    expectChosen('limit-30');
    expect(savedChild()!.daily_limit).toBe(0);
    await release();
    expect(savedChild()!.daily_limit).toBe(30);
    expectChosen('limit-30');
  });

  test('quick taps end with the last choice, here and in the database', async () => {
    const release = holdRequests();
    await fireEvent.press(screen.getByTestId('limit-15'));
    await fireEvent.press(screen.getByTestId('limit-60'));
    await fireEvent.press(screen.getByTestId('limit-30'));
    await release();
    expect(savedChild()!.daily_limit).toBe(30);
    expectChosen('limit-30');
    expect(
      supabaseMock.calls('PATCH').map(({ body }) => body.daily_limit),
    ).toEqual([15, 60, 30]);
  });

  test('an answer from before the change does not undo it on screen', async () => {
    const release = holdRequests();
    await act(async () => {
      liveMock.announce(); // Starts reading the old limit...
      await jest.advanceTimersByTimeAsync(300);
    });
    await fireEvent.press(screen.getByTestId('limit-60'));
    await release();
    expectChosen('limit-60');
    await announceChange();
    expectChosen('limit-60');
  });
});
