import { fireEvent, screen } from '@testing-library/react-native';
import {
  announceChange,
  PARENT,
  renderApp,
  resetAppState,
  seedChild as seedAnyChild,
  seedDay,
  supabaseMock,
} from '../test-utils/helpers';

const MIN = 60 * 1000;

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
});

afterEach(() => {
  jest.useRealTimers();
});

/** A healthy linked phone; older children come first in the list. */
const seedChild = (
  id: string,
  name: string,
  ageMin: number,
  extra: Parameters<typeof seedAnyChild>[0] = {},
) =>
  seedAnyChild({
    id,
    name,
    createdAgoMs: ageMin * MIN,
    protectionOn: true,
    uninstallProtectionOn: true,
    usageAccessOn: true,
    ...extra,
  });

const seedSeen = (childId: string, seen: number) =>
  seedDay({ seen }, { childId });

async function openHome() {
  await renderApp({ role: 'parent', user: PARENT });
  await screen.findByTestId('child-switcher');
}

describe('more than one child', () => {
  test('switching child changes Home and Reports', async () => {
    await seedChild('c1', 'Ali', 60);
    await seedChild('c2', 'Sara', 50);
    await seedSeen('c1', 4);
    await seedSeen('c2', 9);
    await openHome();
    expect(screen.getByTestId('selected-child')).toHaveTextContent(
      "Ali's phone",
    );
    expect(screen.getByTestId('home-seen')).toHaveTextContent('4');

    await fireEvent.press(screen.getByTestId('child-switcher'));
    await fireEvent.press(screen.getByTestId('child-option-c2'));
    expect(screen.getByTestId('selected-child')).toHaveTextContent(
      "Sara's phone",
    );
    expect(screen.getByTestId('home-seen')).toHaveTextContent('9');

    await fireEvent.press(screen.getByTestId('tab-reports'));
    await fireEvent.press(await screen.findByTestId('section-shorts'));
    expect(screen.getByTestId('report-seen-today')).toHaveTextContent(
      '9 Shorts',
    );
  });

  test('another child can be added from the switcher', async () => {
    await seedChild('c1', 'Ali', 60);
    await openHome();
    await fireEvent.press(screen.getByTestId('child-switcher'));
    await fireEvent.press(screen.getByTestId('add-child-button'));
    expect(await screen.findByTestId('add-child-name')).toBeOnTheScreen();
  });

  test('a child that was just added is shown on Home', async () => {
    await seedChild('c1', 'Ali', 60);
    await openHome();
    await seedChild('c2', 'Sara', 0);
    expect(screen.getByTestId('selected-child')).toHaveTextContent(
      "Sara's phone",
    );
  });

  test('Home shows another child when the selected one is removed', async () => {
    await seedChild('c1', 'Ali', 60);
    await seedChild('c2', 'Sara', 50);
    await openHome();
    await fireEvent.press(screen.getByTestId('child-switcher'));
    await fireEvent.press(screen.getByTestId('child-option-c2'));
    supabaseMock.removeChild('c2');
    await announceChange();
    expect(screen.getByTestId('selected-child')).toHaveTextContent(
      "Ali's phone",
    );
  });
});

describe('Alerts tab', () => {
  test('has no dot and no warnings when every phone is fine', async () => {
    await seedChild('c1', 'Ali', 60);
    await openHome();
    expect(screen.queryByTestId('alerts-dot')).toBeNull();
    await fireEvent.press(screen.getByTestId('tab-alerts'));
    expect(await screen.findByTestId('alerts-summary')).toHaveTextContent(
      'No warnings right now.',
    );
    expect(screen.getByText("Ali's phone is protected.")).toBeOnTheScreen();
  });

  test('shows a dot and the warnings of every child', async () => {
    await seedChild('c1', 'Ali', 60);
    await seedChild('c2', 'Sara', 50, { protectionOn: false });
    await openHome();
    // Ali is selected, but Sara's warning still shows on the tab.
    expect(screen.getByTestId('alerts-dot')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-alert')).toBeNull();

    await fireEvent.press(screen.getByTestId('tab-alerts'));
    expect(await screen.findByTestId('alerts-summary')).toHaveTextContent(
      '1 phone needs your attention.',
    );
    expect(screen.getByTestId('alert-c2-protection-off')).toBeOnTheScreen();
  });

  test('the warning on Home opens Alerts', async () => {
    await seedChild('c1', 'Ali', 60, { protectionOn: false });
    await openHome();
    await fireEvent.press(screen.getByTestId('home-alert'));
    expect(await screen.findByTestId('alerts')).toBeOnTheScreen();
  });
});
