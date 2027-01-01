import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type {
  CompositeScreenProps,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ConsentStep } from '../protection/disclosures';

/** The parent's bottom tabs. */
export type ParentTabParamList = {
  Home: undefined;
  Reports: undefined;
  Alerts: undefined;
  Settings: undefined;
};

/** Pages opened from Settings. */
export type InfoPage = 'account' | 'privacy' | 'about';

/**
 * Every screen in the root stack and the params it accepts.
 * Which screens exist at a given moment depends on the saved role and
 * whether a parent is logged in (see RootNavigator).
 */
export type RootStackParamList = {
  Splash: undefined;
  /** Child mode on this phone, or two phones? */
  RoleSelect: undefined;
  /** Two phones: is this the parent's or the child's? */
  WhoAreYou: undefined;
  Login: undefined;
  SignUp: undefined;
  ForgotPassword: { email?: string } | undefined;
  /** The code from an email: finishes a sign-up or sets a new password. */
  EnterCode: { email: string; purpose: 'signup' | 'reset' };
  /** Home, Reports, Alerts and Settings, with the tab bar. */
  ParentTabs: NavigatorScreenParams<ParentTabParamList> | undefined;
  /** Without params: add a new child. With params: new code for that child. */
  AddChild: { childId: string; childName: string } | undefined;
  /** The child's phone: status, rename, unlink and remove. */
  ChildDetail: { childId: string };
  /** Screen time limit, Shorts limit and demo mode. */
  Limits: { childId: string };
  Info: { page: InfoPage };
  /** Child mode on this phone: setup, then who gets it. */
  GivePhone: { childId: string } | undefined;
  AllowedApps: { childId: string };
  /** Asked before a start for a child without any limit. */
  NoLimits: { childId: string };
  /** "change" asks for the current PIN first. */
  SetPin: { mode: 'first' | 'change' };
  /** "new" asks for the PIN first. */
  RecoveryCode: { mode: 'first' | 'new' };
  /** What a child did on the parent's phones in the last week. */
  ChildModeHistory: { childId: string };
  ChildHome: { scannedCode?: string } | undefined;
  ScanCode: undefined;
  /** Explains one setup step and asks for consent before settings open. */
  Consent: { step: ConsentStep };
};

export type RootScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

/** Props of a tab screen, which can also open the root stack's screens. */
export type ParentTabScreenProps<T extends keyof ParentTabParamList> =
  CompositeScreenProps<
    BottomTabScreenProps<ParentTabParamList, T>,
    NativeStackScreenProps<RootStackParamList>
  >;
