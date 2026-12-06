import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * The phone side of app pausing (android/src/main/java/.../AppBlockModule.kt
 * and AppBlockWatch.kt): while a focus session runs, a foreground service
 * reads which app is in front (Usage access) and brings GroupMate over a
 * paused one (Display over other apps). No Accessibility: Play Protect blocks
 * apps installed outside the Play Store that use it (6 Dec), so Reels / Shorts
 * can't be paused on their own in this build. On web, iOS and any build made
 * before this module existed, `available` is false and every call is a quiet
 * no-op.
 */

export type BlockKind = 'app' | 'reels';
export type Blocked = { pkg: string; kind: BlockKind; at: number };
/** `always`: never paused (GroupMate, calls, WhatsApp, Settings, calculators). */
export type LauncherApp = { pkg: string; label: string; always: boolean };
/** The two phone settings app pausing needs. */
export type BlockAccess = { usage: boolean; overlay: boolean };

export const INSTAGRAM = 'com.instagram.android';
export const YOUTUBE = 'com.google.android.youtube';
/**
 * Apps whose Reels / Shorts can be paused while the rest stays open. Empty in
 * this build: telling Reels apart needs Accessibility (a Play Store build
 * could bring back { [INSTAGRAM]: 'Instagram Reels', [YOUTUBE]: 'YouTube
 * Shorts' }, frontend commit ed54355).
 */
export const REELS_APPS: Record<string, string> = {};

export type NativeAppBlock = {
  isEnabled(): boolean;
  status(): BlockAccess;
  refresh(): boolean;
  openSettings(): Promise<boolean>;
  openAppInfo(): Promise<boolean>;
  set(until: number, apps: string[], reels: string[], strict: boolean, reset: boolean): boolean;
  stop(): boolean;
  tried(): number;
  takeBlocked(): Blocked | null;
  grantPass(pkg: string, ms: number): Promise<boolean>;
  goHome(): Promise<boolean>;
  listApps(): Promise<LauncherApp[]>;
};

const native: NativeAppBlock | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeAppBlock>('AppBlock') : null;

/** A stand-in for the web preview (dev/focusTimerFixtures.tsx). */
let preview: NativeAppBlock | null = null;
export function setAppBlockPreview(fake: NativeAppBlock | null): void {
  preview = fake;
}

function impl(): NativeAppBlock | null {
  return preview ?? native;
}

function quiet<T>(fn: (m: NativeAppBlock) => T, fallback: T): T {
  const m = impl();
  if (!m) return fallback;
  try {
    return fn(m);
  } catch {
    return fallback;
  }
}

async function quietAsync<T>(fn: (m: NativeAppBlock) => Promise<T>, fallback: T): Promise<T> {
  const m = impl();
  if (!m) return fallback;
  try {
    return await fn(m);
  } catch {
    return fallback;
  }
}

export const AppBlock = {
  /** App pausing can work on this phone (Android with this build). */
  get available(): boolean {
    return impl() !== null;
  },
  /** Usage access and Display over other apps are both on. */
  isEnabled(): boolean {
    return quiet((m) => m.isEnabled(), false);
  },
  status(): BlockAccess {
    return quiet((m) => m.status(), { usage: false, overlay: false });
  },
  /** The app is in front again: restarts the pausing if a session needs it. */
  refresh(): boolean {
    return quiet((m) => m.refresh(), false);
  },
  /** Opens the next setting still off (Usage access first). */
  openSettings(): Promise<boolean> {
    return quietAsync((m) => m.openSettings(), false);
  },
  openAppInfo(): Promise<boolean> {
    return quietAsync((m) => m.openAppInfo(), false);
  },
  /** Pauses `apps` (whole) and the Reels/Shorts of `reels` until `until` (ms). `reset`: a new session. */
  set(until: number, apps: string[], reels: string[], strict: boolean, reset: boolean): boolean {
    return quiet((m) => m.set(until, apps, reels, strict, reset), false);
  },
  stop(): boolean {
    return quiet((m) => m.stop(), false);
  },
  /** Different paused apps opened this session. */
  tried(): number {
    return quiet((m) => m.tried(), 0);
  },
  /** The paused app that just brought the student back to GroupMate, once. */
  takeBlocked(): Blocked | null {
    return quiet((m) => m.takeBlocked(), null);
  },
  grantPass(pkg: string, ms: number): Promise<boolean> {
    return quietAsync((m) => m.grantPass(pkg, ms), false);
  },
  goHome(): Promise<boolean> {
    return quietAsync((m) => m.goHome(), false);
  },
  listApps(): Promise<LauncherApp[]> {
    return quietAsync((m) => m.listApps(), []);
  },
};
