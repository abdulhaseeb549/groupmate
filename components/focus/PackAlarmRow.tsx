import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { loadAlarmOn, loadStudyTime, onAlarmOnChange, setAlarmOn, timeLabel } from '../../state/studyAlarm';
import { Switch } from '../calendar/parts';
import { card } from '../study/ui';
import { colors, look } from '../../theme';
import { font, Icon } from './parts';

/** BPack's last row: "Alarm · 8:00 PM" with its switch (the study alarm on this phone). */
export function PackAlarmRow() {
  const [time, setTime] = useState<string | null>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const prefs = await loadStudyTime();
      const isOn = await loadAlarmOn(prefs);
      if (!alive) return;
      setTime(timeLabel(prefs.studyTime));
      setOn(isOn);
    })();
    const off = onAlarmOnChange(setOn);
    return () => {
      alive = false;
      off();
    };
  }, []);

  if (!time) return null;
  const label = `Alarm · ${time}`;
  const flip = (v: boolean) => {
    setOn(v);
    void setAlarmOn(v);
  };

  return (
    <Pressable onPress={() => flip(!on)} accessible={false} style={[card, s.row]}>
      <View style={s.tile}>
        <Icon name="bell" size={20} color={look.sun} strokeWidth={1.9} />
      </View>
      <Text style={s.label} numberOfLines={1}>
        {label}
      </Text>
      <Switch value={on} onChange={flip} label={label} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: {
    marginTop: 18,
    borderRadius: 22,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 12,
    paddingRight: 14,
  },
  tile: { width: 40, height: 40, borderRadius: 14, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
});
