import React from 'react';
import { StyleSheet, View } from 'react-native';
import { GoogleSigninButton } from '@react-native-google-signin/google-signin';

type Props = {
  onPress: () => void;
  disabled?: boolean;
};

/** Google's official sign-in button, stretched to full width. */
export function GoogleButton({ onPress, disabled = false }: Props) {
  return (
    <View
      style={[styles.wrapper, disabled && styles.disabled]}
      testID="google-button"
    >
      <GoogleSigninButton
        size={GoogleSigninButton.Size.Wide}
        color={GoogleSigninButton.Color.Light}
        onPress={onPress}
        disabled={disabled}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'stretch',
  },
  button: {
    width: '100%',
    height: 52,
  },
  disabled: {
    opacity: 0.6,
  },
});
