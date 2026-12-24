import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ConsentStep } from '../protection/disclosures';

/**
 * Every screen in the root stack and the params it accepts.
 * Which screens exist at a given moment depends on the saved role and
 * whether a parent is logged in (see RootNavigator).
 */
export type RootStackParamList = {
  Splash: undefined;
  RoleSelect: undefined;
  Login: undefined;
  SignUp: undefined;
  ForgotPassword: { email?: string } | undefined;
  ParentHome: undefined;
  /** Without params: add a new child. With params: new code for that child. */
  AddChild: { childId: string; childName: string } | undefined;
  ChildDetail: { childId: string };
  Settings: undefined;
  ChildHome: { scannedCode?: string } | undefined;
  ScanCode: undefined;
  /** Explains one setup step and asks for consent before settings open. */
  Consent: { step: ConsentStep };
};

export type RootScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;
