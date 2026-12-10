import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen } from '@testing-library/react-native';
import App from '../src/App';
import { SPLASH_DURATION_MS } from '../src/onboarding/screens/SplashScreen';
import { saveRole } from '../src/shared/storage/roleStorage';

async function passSplash() {
  await act(async () => {
    jest.advanceTimersByTime(SPLASH_DURATION_MS);
  });
}

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.useRealTimers();
});

test('shows the splash screen first', async () => {
  await render(<App />);
  expect(screen.getByTestId('splash-screen')).toBeOnTheScreen();
  expect(screen.getByText('SensoryGuard')).toBeOnTheScreen();
});

test('goes to role selection on first launch', async () => {
  await render(<App />);
  await passSplash();
  expect(await screen.findByText('Which one are you?')).toBeOnTheScreen();
});

test('skips role selection when parent was chosen before', async () => {
  await saveRole('parent');
  await render(<App />);
  await passSplash();
  expect(await screen.findByText('Parent mode')).toBeOnTheScreen();
});

test('skips role selection when child was chosen before', async () => {
  await saveRole('child');
  await render(<App />);
  await passSplash();
  expect(await screen.findByText('Child mode')).toBeOnTheScreen();
});
