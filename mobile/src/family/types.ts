export type ChildStatus = 'waiting' | 'connected';

/** One app in a day's screen time report. */
export type AppUsage = {
  name: string;
  packageName: string;
  ms: number;
};

/** What a child's phone reported for one day. */
export type DayCounts = {
  /** Shorts the child watched that day. */
  seen: number;
  /** Shorts SensoryGuard covered that day. */
  hidden: number;
  /** Total screen time that day, in ms. */
  screenTimeMs: number;
  /** Most-used apps that day, longest first. */
  topApps: AppUsage[];
};

/** The parent's controls for a child's phone. */
export type ChildControls = {
  /** Cover every Short (to show how SensoryGuard works). */
  demoMode: boolean;
  /** Shorts allowed per day; 0 means no limit. */
  dailyLimit: number;
  /** Screen time allowed per day in minutes; 0 means no limit. */
  screenTimeLimit: number;
};

/** What a parent can change about a child. */
export type ChildChanges = Partial<ChildControls & { name: string }>;

/** A child with its linked phone and the reports of the last week. */
export type ChildRecord = ChildControls & {
  id: string;
  name: string;
  /** "connected" once a phone is linked. */
  status: ChildStatus;
  createdAtMs: number | null;
  deviceModel: string | null;
  pairedAtMs: number | null;
  /** When the linked phone last reported. */
  lastSeenAtMs: number | null;
  /** As last reported by the phone; null if not reported yet. */
  protectionOn: boolean | null;
  protectionChangedAtMs: number | null;
  uninstallProtectionOn: boolean | null;
  /** Whether screen time can be measured. */
  usageAccessOn: boolean | null;
  /** Reports by day ("yyyy-mm-dd"). Days without a report are missing. */
  days: Record<string, DayCounts>;
};

export type IssuedCode = {
  childId: string;
  code: string;
  expiresAtMs: number;
};
