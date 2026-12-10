/* global jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

/**
 * Fake Firebase Auth. Keeps one signed-in user in memory and notifies
 * listeners like the real SDK. Tests can control it through __mock.
 */
jest.mock('@react-native-firebase/auth', () => {
  const mockState = { user: null, listeners: new Set(), nextError: null };
  const mockAuth = {
    get currentUser() {
      return mockState.user;
    },
  };
  const notify = () => mockState.listeners.forEach(cb => cb(mockState.user));
  const failIfQueued = () => {
    if (mockState.nextError) {
      const error = mockState.nextError;
      mockState.nextError = null;
      throw error;
    }
  };
  const makeUser = (email, displayName = null) => ({
    uid: `uid-${email}`,
    email,
    displayName,
  });

  return {
    getAuth: jest.fn(() => mockAuth),
    onAuthStateChanged: jest.fn((_auth, callback) => {
      mockState.listeners.add(callback);
      callback(mockState.user);
      return () => mockState.listeners.delete(callback);
    }),
    signInWithEmailAndPassword: jest.fn(async (_auth, email) => {
      failIfQueued();
      mockState.user = makeUser(email);
      notify();
      return { user: mockState.user };
    }),
    createUserWithEmailAndPassword: jest.fn(async (_auth, email) => {
      failIfQueued();
      mockState.user = makeUser(email);
      notify();
      return { user: mockState.user };
    }),
    updateProfile: jest.fn(async (user, profile) => {
      user.displayName = profile.displayName ?? null;
    }),
    sendPasswordResetEmail: jest.fn(async () => {
      failIfQueued();
    }),
    signInWithCredential: jest.fn(async () => {
      failIfQueued();
      mockState.user = makeUser('google.user@gmail.com', 'Google User');
      notify();
      return { user: mockState.user };
    }),
    signOut: jest.fn(async () => {
      mockState.user = null;
      notify();
    }),
    GoogleAuthProvider: {
      credential: jest.fn(idToken => ({ providerId: 'google.com', idToken })),
    },
    __mock: {
      reset() {
        mockState.user = null;
        mockState.listeners.clear();
        mockState.nextError = null;
      },
      setUser(email, displayName) {
        mockState.user = email ? makeUser(email, displayName) : null;
        notify();
      },
      failNextCall(code) {
        mockState.nextError = Object.assign(new Error(code), { code });
      },
    },
  };
});

/** Fake Google Sign-In: always picks a test account unless told otherwise. */
jest.mock('@react-native-google-signin/google-signin', () => {
  const { Pressable, Text } = require('react-native');
  const mockReact = require('react');

  const GoogleSigninButton = ({ onPress, disabled }) =>
    mockReact.createElement(
      Pressable,
      {
        onPress,
        disabled,
        testID: 'google-signin-native',
        accessibilityRole: 'button',
      },
      mockReact.createElement(Text, null, 'Sign in with Google'),
    );
  GoogleSigninButton.Size = { Icon: 2, Standard: 0, Wide: 1 };
  GoogleSigninButton.Color = { Dark: 'dark', Light: 'light' };

  return {
    GoogleSignin: {
      configure: jest.fn(),
      hasPlayServices: jest.fn(async () => true),
      signIn: jest.fn(async () => ({
        type: 'success',
        data: {
          idToken: 'mock-id-token',
          user: { email: 'google.user@gmail.com' },
        },
      })),
      signOut: jest.fn(async () => null),
    },
    GoogleSigninButton,
    isSuccessResponse: response => response.type === 'success',
    statusCodes: {
      SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
      IN_PROGRESS: 'IN_PROGRESS',
      PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
      SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
    },
  };
});

jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);
