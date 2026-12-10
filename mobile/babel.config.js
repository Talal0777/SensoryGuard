module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Required by react-native-reanimated 4. Must stay the LAST plugin.
  plugins: ['react-native-worklets/plugin'],
};
