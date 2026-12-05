import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * The phone side of screen time (android/src/main/java/.../ScreenTimeModule.kt):
 * app minutes and unlocks from Android's usage log, once the student turns
 * on "Usage access" for GroupMate. On web, iOS and any build made before this
 * module existed, `available` is false and the reads come back empty.
 */

export type AppUse = {
  pkg: string;
  ms: number;
  /** Has a home-screen icon (a real app, not a system part). */
  launchable: boolean;
  /** GroupMate itself. */
  own: boolean;
};

export type UsageWindow = { totalMs: number; unlocks: number; apps: AppUse[] };

export type AppInfo = { pkg: string; label: string | null; icon: string | null };

export type NativeScreenTime = {
  hasAccess(): boolean;
  openAccessSettings(): Promise<boolean>;
  windows(starts: number[], ends: number[]): Promise<UsageWindow[]>;
  apps(pkgs: string[], size: number): Promise<AppInfo[]>;
};

const native: NativeScreenTime | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeScreenTime>('ScreenTime') : null;

/** A stand-in for the web preview (dev/screenTimeFixtures.tsx). */
let preview: NativeScreenTime | null = null;
export function setScreenTimePreview(fake: NativeScreenTime | null): void {
  preview = fake;
}

function impl(): NativeScreenTime | null {
  return preview ?? native;
}

const EMPTY: UsageWindow = { totalMs: 0, unlocks: 0, apps: [] };

export const ScreenTime = {
  /** This phone can show screen time (Android with this build). */
  get available(): boolean {
    return impl() !== null;
  },
  hasAccess(): boolean {
    const m = impl();
    if (!m) return false;
    try {
      return m.hasAccess();
    } catch {
      return false;
    }
  },
  async openAccessSettings(): Promise<boolean> {
    const m = impl();
    if (!m) return false;
    try {
      return await m.openAccessSettings();
    } catch {
      return false;
    }
  },
  /** One reading per [start, end) window, epoch ms. Throws when the read fails. */
  async windows(spans: { start: number; end: number }[]): Promise<UsageWindow[]> {
    const m = impl();
    if (!m) return spans.map(() => EMPTY);
    return m.windows(
      spans.map((s) => s.start),
      spans.map((s) => s.end)
    );
  },
  async apps(pkgs: string[], size: number): Promise<AppInfo[]> {
    const m = impl();
    if (!m || pkgs.length === 0) return [];
    try {
      return await m.apps(pkgs, size);
    } catch {
      return pkgs.map((pkg) => ({ pkg, label: null, icon: null }));
    }
  },
};
