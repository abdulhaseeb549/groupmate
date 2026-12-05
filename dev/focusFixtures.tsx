import { useEffect, useRef, useState } from 'react';
import { setFocusLockPreview } from '../modules/focus-lock';
import { AlarmScreen } from '../components/focus/StudyAlarmHost';
import { FocusSettingsPage } from '../components/focus/FocusSettings';
import { focusDevOverrides, setFocusView, startFocus } from '../state/focus';
import { AlarmData, saveFocusPrefs, showAlarmScreen, studyAlarmDevOverrides, useShownAlarm } from '../state/studyAlarm';
import { packApi, Pack } from '../state/studyPack';
import { localIso } from '../state/studyCall';

/**
 * Alarm and focus fakes for DEV_PREVIEW (boards BAlarm, BFocus, the
 * "Focus is on" screen, FFocusSet). On web, `?focus=alarm|focus|pinned|settings`
 * opens one. A fake phone module stands in for pinning and Do Not Disturb, so
 * the Android-only parts can be looked at; nothing here is proof they work.
 */

let installed = false;

export function installFocusFixtures() {
  if (installed) return;
  installed = true;
  focusDevOverrides.noNetwork = true;
  studyAlarmDevOverrides.loadPrefs = async () => ({ studyTime: '20:00', studyDays: [1, 2, 3, 4, 5, 6], studyMinutes: 25, saved: true });
  studyAlarmDevOverrides.savePrefs = async () => ({ error: null });
  setFocusLockPreview({
    pinState: () => 'pinned',
    startPinning: async () => true,
    stopPinning: async () => true,
    hasDndAccess: () => true,
    openDndSettings: async () => true,
    setDoNotDisturb: async () => true,
    canScheduleExactAlarms: () => false,
    openExactAlarmSettings: async () => true,
  });
  void saveFocusPrefs({ pin: true, dnd: true });
}

function which(): string | null {
  try {
    const search = (globalThis as { location?: { search?: string } }).location?.search;
    return search ? new URLSearchParams(search).get('focus') : null;
  } catch {
    return null;
  }
}

const ALARM: AlarmData = {
  kind: 'study_alarm',
  source: 'daily',
  at: `${localIso()}T20:00`,
  minutes: 25,
  title: null,
  sessionId: null,
  packId: null,
};

export function FocusPreviewStart() {
  const done = useRef(false);
  const [page, setPage] = useState<string | null>(null);
  const [pack, setPack] = useState<Pack | null>(null);
  const shown = useShownAlarm();

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const name = which();
    setPage(name);
    if (name === 'alarm') {
      void packApi.get('preview-pack').then((out) => {
        if (out.ok) setPack({ ...out.data, mcqCount: 12, writtenCount: 2 });
        showAlarmScreen(ALARM);
      });
    } else if (name === 'focus' || name === 'pinned') {
      startFocus({ title: 'Integration by parts, Normal forms', minutes: 25, packId: 'preview-pack', startedAt: Date.now() - (6 * 60 + 18) * 1000 });
      if (name === 'pinned') setFocusView('away');
    }
  }, []);

  if (page === 'alarm' && shown) return <AlarmScreen data={shown} pack={pack} />;
  if (page === 'settings') return <FocusSettingsPage visible onClose={() => setPage(null)} />;
  return null;
}
