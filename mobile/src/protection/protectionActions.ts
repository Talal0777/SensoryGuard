import NativeProtection from '../native/NativeProtection';

/** Buttons in child mode that open Android settings screens. */
export const protectionActions = {
  openAccessibilitySettings: () =>
    NativeProtection?.openAccessibilitySettings(),
  openAppSettings: () => NativeProtection?.openAppSettings(),
  openUsageAccessSettings: () => NativeProtection?.openUsageAccessSettings(),
  enableUninstallProtection: () =>
    NativeProtection?.enableUninstallProtection(),
};
