import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * Native (Kotlin) side of child-mode protection.
 * Android implementation: android/app/src/main/java/com/sensoryguard/protection/
 */
export type ProtectionStatus = {
  /** SensoryGuard's accessibility service is switched on in Android settings. */
  accessibilityEnabled: boolean;
  /** Test mode: every new Short is covered, to demo the overlay without AI. */
  testMode: boolean;
  /** Number of Shorts the service has detected since the counter was reset. */
  shortsDetected: number;
  /** When the last Short was detected (ms since epoch), 0 if never. */
  lastShortAtMs: number;
  /** What the service last saw in YouTube, for troubleshooting. */
  debugInfo: string;
};

export interface Spec extends TurboModule {
  getStatus(): Promise<ProtectionStatus>;
  openAccessibilitySettings(): void;
  openAppSettings(): void;
  setTestMode(enabled: boolean): void;
  showTestOverlay(delayMs: number): void;
  resetCounter(): void;
}

/** Null where the native module does not exist (tests, other platforms). */
export default TurboModuleRegistry.get<Spec>('SensoryGuardProtection');
