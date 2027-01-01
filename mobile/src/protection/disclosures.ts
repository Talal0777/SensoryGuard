import { protectionActions } from './protectionActions';

/**
 * The setup steps that need consent before Android settings open. The first
 * three are for a child's own phone, the others for Child mode on a parent's.
 */
export type ConsentStep =
  | 'protection'
  | 'usage'
  | 'uninstall'
  | 'parent-protection'
  | 'parent-usage';

type Disclosure = {
  title: string;
  /** What SensoryGuard uses, why, and that it also works while closed. */
  intro: string;
  sections: { heading: string; points: string[] }[];
  /** Where the information goes. */
  storage: string;
  /** The parent agrees for their own phone, and not a child with a parent. */
  forParent?: boolean;
  /** Opens the Android settings screen, once the user has agreed. */
  onAgree: () => void;
};

/** For a child's own phone. */
const STORAGE_NOTE =
  "What your parent can see is saved in their SensoryGuard account, in our database at Supabase, in Singapore. It is not used for ads. Your parent can delete it, and you can switch this off in this phone's settings.";

/** For Child mode on the parent's phone. */
const PARENT_STORAGE_NOTE =
  "What is sent is saved in your SensoryGuard account, in our database at Supabase, in Singapore. It is not used for ads. You can delete it by removing the child or your account, and you can switch this off in this phone's settings at any time.";

/**
 * What the phone explains before each step. Google Play requires
 * this: each permission has its own text, shown right before it is asked for.
 *
 * Keep it true. When ShortsAccessibilityService, ScreenTime or CloudReporter
 * (Kotlin) read or send something new, update the text here as well.
 */
export const disclosures: Record<ConsentStep, Disclosure> = {
  protection: {
    title: 'Before you turn on protection',
    intro:
      "SensoryGuard uses Android's AccessibilityService API to notice and count YouTube Shorts, and to cover the screen when your parent's controls say so. It works all the time, even when SensoryGuard is closed.",
    sections: [
      {
        heading: 'What it looks at',
        points: [
          'Which app is open on this phone.',
          'The text on the YouTube screen while Shorts is open, such as channel names and titles, to tell one Short from the next. This text is not saved or sent.',
        ],
      },
      {
        heading: 'What it can do',
        points: [
          'Cover a Short, or cover apps when the daily screen time is used up.',
          'Swipe to the next Short or go to the home screen, when you tap the button on the cover.',
        ],
      },
      {
        heading: 'What your parent can see',
        points: [
          'How many Shorts were watched and hidden each day.',
          'If protection is on, and when this phone was last online.',
        ],
      },
      {
        heading: 'What it does not do',
        points: ['It does not read your messages or passwords.'],
      },
    ],
    storage: STORAGE_NOTE,
    onAgree: protectionActions.openAccessibilitySettings,
  },
  usage: {
    title: 'Before you allow screen time',
    intro:
      "SensoryGuard uses Android's Usage access to measure screen time and to follow the daily limit your parent sets. It works all the time, even when SensoryGuard is closed.",
    sections: [
      {
        heading: 'What it looks at',
        points: ['Which apps are used on this phone, and for how long.'],
      },
      {
        heading: 'What your parent can see',
        points: [
          'The total screen time each day.',
          'The most-used apps each day, and the time spent in each one.',
          'If Usage access is on.',
        ],
      },
      {
        heading: 'What it does not do',
        points: ['Usage access does not show what you do inside an app.'],
      },
    ],
    storage: STORAGE_NOTE,
    onAgree: protectionActions.openUsageAccessSettings,
  },
  uninstall: {
    title: 'Before you turn on uninstall protection',
    intro:
      'SensoryGuard becomes a device admin app on this phone. Android will then not remove SensoryGuard until this is switched off in settings.',
    sections: [
      {
        heading: 'What your parent can see',
        points: ['If uninstall protection is on or off.'],
      },
      {
        heading: 'What it does not do',
        points: [
          'It cannot lock or erase this phone, or change its settings.',
          'It does not collect any other information.',
        ],
      },
    ],
    storage: STORAGE_NOTE,
    onAgree: protectionActions.enableUninstallProtection,
  },
  'parent-protection': {
    title: 'Before you turn on protection',
    forParent: true,
    intro:
      "SensoryGuard uses Android's AccessibilityService API on your phone to count and cover YouTube Shorts, and to cover the apps you did not allow. It does this only while Child mode is on, also when SensoryGuard is closed. When Child mode is off, it does not check, count or cover anything.",
    sections: [
      {
        heading: 'What it looks at, only during Child mode',
        points: [
          'Which apps and windows are open, and if there is a phone call, so that calls always work.',
          'The text on the YouTube screen while Shorts is open, such as channel names and titles, to tell one Short from the next. This text is not saved or sent.',
        ],
      },
      {
        heading: 'What it can do, only during Child mode',
        points: [
          'Cover a Short, an app you did not allow, or every app when the screen time is used up.',
          'Close Shorts, swipe to the next Short, or go to the home screen.',
        ],
      },
      {
        heading: 'What is sent to your account',
        points: [
          'Which child had the phone, and when Child mode started and ended.',
          'How many Shorts were watched and hidden each day.',
          "This phone's model, if protection was on, and when it last reported.",
        ],
      },
      {
        heading: 'What it does not do',
        points: [
          'It does not read your messages or passwords.',
          'It does not send anything about how you use your phone yourself.',
        ],
      },
    ],
    storage: PARENT_STORAGE_NOTE,
    onAgree: protectionActions.openAccessibilitySettings,
  },
  'parent-usage': {
    title: 'Before you allow screen time',
    forParent: true,
    intro:
      "SensoryGuard uses Android's Usage access to measure how long your child uses this phone, and to follow the daily limit you set. It does this only for the time that Child mode is on, also when SensoryGuard is closed.",
    sections: [
      {
        heading: 'What it looks at, only during Child mode',
        points: ['Which apps are used on this phone, and for how long.'],
      },
      {
        heading: 'What is sent to your account',
        points: [
          "Your child's screen time on this phone each day.",
          'The apps your child used most, and the time spent in each one.',
        ],
      },
      {
        heading: 'What it does not do',
        points: [
          'Usage access does not show what happens inside an app.',
          'The apps you use yourself, before or after Child mode, are not counted or sent.',
        ],
      },
    ],
    storage: PARENT_STORAGE_NOTE,
    onAgree: protectionActions.openUsageAccessSettings,
  },
};
