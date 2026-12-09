import Constants from 'expo-constants';

const REPO = 'abdulhaseeb549/groupmate';

export type UpdateCheckResult =
  | { status: 'up_to_date'; currentBuild: number }
  | { status: 'update_available'; currentBuild: number; latestBuild: number; downloadUrl: string; releaseUrl: string }
  | { status: 'unknown'; message: string };

/**
 * Compares this install's baked-in build number (embedded into app.json's
 * extra.buildNumber by .github/workflows/build-apk.yml at CI build time)
 * against GitHub's latest release tag ("build-N"). A dev/Expo Go run has no
 * baked-in number, so it reads as 'unknown' rather than falsely "up to
 * date" — build numbers only mean anything for the installed APK.
 */
export async function checkForUpdate(): Promise<UpdateCheckResult> {
  const currentBuild = Number(Constants.expoConfig?.extra?.buildNumber ?? 0);
  if (currentBuild === 0) {
    return { status: 'unknown', message: 'Build numbers only apply to the installed APK, not this dev session.' };
  }

  // A test APK (built from the test-apk branch) also offers newer test
  // builds; a normal install only ever sees /releases/latest, which skips
  // pre-releases, so students never get a test build.
  const testChannel = Constants.expoConfig?.extra?.channel === 'test';

  try {
    let data: { tag_name?: string; assets?: unknown[]; html_url?: string };
    if (testChannel) {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=10`);
      if (!res.ok) {
        return { status: 'unknown', message: 'Could not reach GitHub to check for updates.' };
      }
      const list = (await res.json()) as { tag_name?: string; assets?: unknown[]; html_url?: string }[];
      const num = (t?: string) => Number(/^(?:test-)?build-(\d+)$/.exec(t ?? '')?.[1] ?? 0);
      data = list.reduce((best, r) => (num(r.tag_name) > num(best.tag_name) ? r : best), {} as (typeof list)[number]);
    } else {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
      if (!res.ok) {
        return { status: 'unknown', message: 'Could not reach GitHub to check for updates.' };
      }
      data = await res.json();
    }
    const match = /^(?:test-)?build-(\d+)$/.exec(data.tag_name ?? '');
    const latestBuild = match ? Number(match[1]) : 0;
    const asset = ((data.assets ?? []) as { name: string; browser_download_url: string }[]).find((a) =>
      a.name.endsWith('.apk')
    );

    if (!asset || latestBuild <= currentBuild) {
      return { status: 'up_to_date', currentBuild };
    }
    return {
      status: 'update_available',
      currentBuild,
      latestBuild,
      downloadUrl: (await fastCopy(data.tag_name ?? '')) ?? asset.browser_download_url,
      releaseUrl: data.html_url ?? '',
    };
  } catch {
    return { status: 'unknown', message: 'Could not reach GitHub to check for updates.' };
  }
}

/**
 * build-apk.yml also copies each test APK to Supabase Storage
 * (apk/<tag>.apk), because GitHub's release download host crawled at
 * ~50 KB/s in India (9 Dec 2026) while Supabase is served from Mumbai.
 * Returns that copy's link when it is really there (a 1-byte range read),
 * otherwise null, so the GitHub file is used.
 */
async function fastCopy(tag: string): Promise<string | null> {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!base || !/^(?:test-)?build-\d+$/.test(tag)) return null;
  const url = `${base}/storage/v1/object/public/apk/${tag}.apk`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-0' }, signal: controller.signal });
    return res.ok ? url : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
