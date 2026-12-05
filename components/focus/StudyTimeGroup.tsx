import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { FocusLock } from '../../modules/focus-lock';
import { loadAlarmOn, loadFocusPrefs, loadStudyTime, onAlarmOnChange, timeLabel } from '../../state/studyAlarm';
import { Rise } from '../home/homeMotion';
import { Group, ListRow } from '../settings/parts';
import { look } from '../../theme';
import { FocusSettingsPage } from './FocusSettings';
import { night } from './parts';

// Board NSettings: the Study time tile's ink has no token.
const STUDY_INK = '#9A6400';

/**
 * NSettings' "Study time" and "Paused apps" rows, as Study time (the
 * alarm: time and days) and Focus (pin and Do Not Disturb). Both open
 * FFocusSet. Focus shows only where the phone can pin (the Android app).
 */
export function StudyTimeGroup({ delay = 120 }: { delay?: number }) {
  const [open, setOpen] = useState<'time' | 'focus' | null>(null);
  const [time, setTime] = useState<string | undefined>(undefined);
  const [focus, setFocus] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (open) return;
    let alive = true;
    void (async () => {
      const prefs = await loadStudyTime();
      const [on, f] = await Promise.all([loadAlarmOn(prefs), loadFocusPrefs()]);
      if (!alive) return;
      setTime(on ? timeLabel(prefs.studyTime) : 'Off');
      setFocus(f.pin || (f.dnd && FocusLock.hasDndAccess()) ? 'On' : 'Off');
    })();
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(
    () =>
      onAlarmOnChange((on) => {
        if (!on) setTime('Off');
      }),
    []
  );

  return (
    <>
      <Rise delay={delay}>
        <Group style={styles.group}>
          <ListRow first glyph="clock" tile={look.butter} ink={STUDY_INK} label="Study time" value={time} onPress={() => setOpen('time')} />
          {FocusLock.available ? (
            <ListRow glyph="lock" tile={night.coralPale} ink={night.coral} label="Focus" value={focus} onPress={() => setOpen('focus')} />
          ) : null}
        </Group>
      </Rise>
      <FocusSettingsPage visible={open !== null} section={open ?? 'time'} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: 12 },
});
