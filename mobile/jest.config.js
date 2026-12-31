module.exports = {
  preset: '@react-native/jest-preset',
  // Tests that control the clock start at noon today, so none of them passes
  // midnight by accident when it is run late in the evening.
  fakeTimers: { now: new Date().setHours(12, 0, 0, 0) },
  setupFiles: ['./jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|react-native-url-polyfill|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-svg|react-native-keyboard-controller|react-native-reanimated|react-native-worklets)/)',
  ],
};
