import React from 'react';
import { render, screen } from '@testing-library/react-native';
import App from '../src/App';
import { renderApp, resetAppState } from '../test-utils/helpers';

beforeEach(async () => {
  jest.useFakeTimers();
  await resetAppState();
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
  await renderApp();
  expect(await screen.findByText('Which one are you?')).toBeOnTheScreen();
});

test('a parent who is logged out sees the login screen', async () => {
  await renderApp({ role: 'parent' });
  expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  expect(screen.getByText('Welcome back')).toBeOnTheScreen();
});

test('a parent who is logged in goes straight to parent home', async () => {
  await renderApp({
    role: 'parent',
    user: { email: 'ayesha@example.com', displayName: 'Ayesha Khan' },
  });
  expect(await screen.findByText('Hi, Ayesha')).toBeOnTheScreen();
  expect(screen.getByText('ayesha@example.com')).toBeOnTheScreen();
});

test('a child device that is not linked yet asks to link to a parent', async () => {
  await renderApp({ role: 'child' });
  expect(await screen.findByText('Link to your parent')).toBeOnTheScreen();
});
