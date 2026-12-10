import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RoleSelectScreen } from '../src/onboarding/screens/RoleSelectScreen';
import { getSavedRole } from '../src/shared/storage/roleStorage';

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  const navigation = { replace: jest.fn() };
  const props = {
    navigation,
    route: { key: 'RoleSelect-1', name: 'RoleSelect' },
  } as unknown as React.ComponentProps<typeof RoleSelectScreen>;

  return render(
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <RoleSelectScreen {...props} />
    </SafeAreaProvider>,
  ).then(() => navigation);
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('shows the title, question and both options', async () => {
  await renderScreen();
  expect(screen.getByText('Get started')).toBeOnTheScreen();
  expect(screen.getByText('Which one are you?')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: "I'm a parent" })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: "I'm a child" })).toBeOnTheScreen();
});

test('Continue is disabled until a role is picked', async () => {
  await renderScreen();
  expect(screen.getByTestId('continue-button')).toBeDisabled();

  await fireEvent.press(screen.getByTestId('role-child'));
  expect(screen.getByTestId('continue-button')).toBeEnabled();
});

test('marks only the selected card as checked', async () => {
  await renderScreen();
  await fireEvent.press(screen.getByTestId('role-parent'));

  expect(screen.getByTestId('role-parent')).toBeChecked();
  expect(screen.getByTestId('role-child')).not.toBeChecked();
  expect(screen.getByTestId('role-parent-check')).toBeOnTheScreen();
  expect(screen.queryByTestId('role-child-check')).toBeNull();
});

test('saves the parent role and opens parent mode', async () => {
  const navigation = await renderScreen();
  await fireEvent.press(screen.getByTestId('role-parent'));
  await fireEvent.press(screen.getByTestId('continue-button'));

  expect(await getSavedRole()).toBe('parent');
  expect(navigation.replace).toHaveBeenCalledWith('ParentHome');
});

test('saves the child role and opens child mode', async () => {
  const navigation = await renderScreen();
  await fireEvent.press(screen.getByTestId('role-child'));
  await fireEvent.press(screen.getByTestId('continue-button'));

  expect(await getSavedRole()).toBe('child');
  expect(navigation.replace).toHaveBeenCalledWith('ChildHome');
});
