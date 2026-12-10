import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/** Every screen in the root stack and the params it accepts. */
export type RootStackParamList = {
  Splash: undefined;
  RoleSelect: undefined;
  ParentHome: undefined;
  ChildHome: undefined;
};

export type RootScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;
