import { fireEvent, screen } from '@testing-library/react-native';
import { getSavedRole } from '../src/shared/storage/roleStorage';
import { renderApp, resetAppState } from '../test-utils/helpers';

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
  await renderApp();
  await screen.findByText('How will you use this phone?');
});

/** Two phones: the next page asks whose phone this is. */
async function supervise() {
  await fireEvent.press(screen.getByTestId('use-supervise'));
  await fireEvent.press(screen.getByTestId('continue-button'));
  await screen.findByTestId('who-are-you');
}

afterEach(() => {
  jest.useRealTimers();
});

test('first asks how this phone will be used', async () => {
  expect(screen.getByText('Get started')).toBeOnTheScreen();
  ['use-child-mode', 'use-supervise'].forEach(card =>
    expect(screen.getByTestId(card)).not.toBeChecked(),
  );
  expect(screen.getByText('Child mode')).toBeOnTheScreen();
  expect(screen.getByText('Supervise other devices')).toBeOnTheScreen();
  expect(screen.getByTestId('continue-button')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('use-child-mode'));
  expect(screen.getByTestId('use-child-mode')).toBeChecked();
  expect(screen.getByTestId('use-supervise')).not.toBeChecked();
  expect(screen.getByTestId('continue-button')).toBeEnabled();
});

test('Child mode leads to the parent login', async () => {
  await fireEvent.press(screen.getByTestId('use-child-mode'));
  await fireEvent.press(screen.getByTestId('continue-button'));
  expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  expect(await getSavedRole()).toBe('parent');
});

test('shows the title, question and both options', async () => {
  await supervise();
  expect(
    screen.getByRole('header', { name: 'Supervise other devices' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Which one are you?')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: "I'm a parent" })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: "I'm a child" })).toBeOnTheScreen();
});

test('Continue is disabled until a role is picked', async () => {
  await supervise();
  expect(screen.getByTestId('continue-button')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('role-child'));
  expect(screen.getByTestId('continue-button')).toBeEnabled();
});

test('marks only the selected card as checked', async () => {
  await supervise();
  await fireEvent.press(screen.getByTestId('role-parent'));
  expect(screen.getByTestId('role-parent')).toBeChecked();
  expect(screen.getByTestId('role-child')).not.toBeChecked();
  expect(screen.getByTestId('role-parent-check')).toBeOnTheScreen();
  expect(screen.queryByTestId('role-child-check')).toBeNull();
});

test('choosing parent saves the role and opens the login screen', async () => {
  await supervise();
  await fireEvent.press(screen.getByTestId('role-parent'));
  await fireEvent.press(screen.getByTestId('continue-button'));
  expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  expect(await getSavedRole()).toBe('parent');
});

test('choosing child saves the role and opens child mode', async () => {
  await supervise();
  await fireEvent.press(screen.getByTestId('role-child'));
  await fireEvent.press(screen.getByTestId('continue-button'));
  expect(await screen.findByText('Link to your parent')).toBeOnTheScreen();
  expect(await getSavedRole()).toBe('child');
});
