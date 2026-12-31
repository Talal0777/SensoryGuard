import { protectionActions } from './protectionActions';

/** The setup steps that need consent before Android settings open. */
export type ConsentStep = 'protection' | 'usage' | 'uninstall';

type Disclosure = {
  title: string;
  /** What SensoryGuard uses, why, and that it also works while closed. */
  intro: string;
  sections: { heading: string; points: string[] }[];
  /** Opens the Android settings screen, once the user has agreed. */
  onAgree: () => void;
};

/**
 * What the child's phone explains before each step. Google Play requires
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
    onAgree: protectionActions.enableUninstallProtection,
  },
};

/** Where the information goes. True for every step. */
export const STORAGE_NOTE =
  "What your parent can see is saved in their SensoryGuard account, in our database at Supabase, in Singapore. It is not used for ads. Your parent can delete it, and you can switch this off in this phone's settings.";
