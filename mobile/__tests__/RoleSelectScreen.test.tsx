import { fireEvent, screen } from '@testing-library/react-native';
import { getSavedRole } from '../src/shared/storage/roleStorage';
import { renderApp, resetAppState } from '../test-utils/helpers';

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
  await renderApp();
});

afterEach(() => {
  jest.useRealTimers();
});

test('shows the title, question and both options', () => {
  expect(screen.getByText('Get started')).toBeOnTheScreen();
  expect(screen.getByText('Which one are you?')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: "I'm a parent" })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: "I'm a child" })).toBeOnTheScreen();
});

test('Continue is disabled until a role is picked', async () => {
  expect(screen.getByTestId('continue-button')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('role-child'));
  expect(screen.getByTestId('continue-button')).toBeEnabled();
});

test('marks only the selected card as checked', async () => {
  await fireEvent.press(screen.getByTestId('role-parent'));
  expect(screen.getByTestId('role-parent')).toBeChecked();
  expect(screen.getByTestId('role-child')).not.toBeChecked();
  expect(screen.getByTestId('role-parent-check')).toBeOnTheScreen();
  expect(screen.queryByTestId('role-child-check')).toBeNull();
});

test('choosing parent saves the role and opens the login screen', async () => {
  await fireEvent.press(screen.getByTestId('role-parent'));
  await fireEvent.press(screen.getByTestId('continue-button'));
  expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  expect(await getSavedRole()).toBe('parent');
});

test('choosing child saves the role and opens child mode', async () => {
  await fireEvent.press(screen.getByTestId('role-child'));
  await fireEvent.press(screen.getByTestId('continue-button'));
  expect(await screen.findByText('Link to your parent')).toBeOnTheScreen();
  expect(await getSavedRole()).toBe('child');
});
