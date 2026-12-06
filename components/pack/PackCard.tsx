import { useCallback, useEffect, useState } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { PressScale } from '../home/homeMotion';
import { SHEEN, Sheen } from '../home/Sheen';
import { useNavigation } from '../../state/NavigationProvider';
import { Pack, packApi } from '../../state/studyPack';
import { look } from '../../theme';
import { font, PlayMark, Sparkle } from '../study/ui';
import { Art } from '../books/bookArt';

/**
 * Today's pack on Home, in the sun "start with" style of board BPack.
 * With a pack: its minutes and topics, and a tap opens it. Without one:
 * "What did you learn today?", and a tap opens BLearned.
 *
 * For HomeScreen: `<PackCard />` (optionally `refreshKey` to re-read it
 * when Home comes back into view, and `style` for the outer margin).
 */
export function PackCard({ refreshKey, style }: { refreshKey?: string | number; style?: StyleProp<ViewStyle> }) {
  const { openPack, packRoute } = useNavigation();
  const [pack, setPack] = useState<Pack | null | undefined>(undefined);

  const load = useCallback(async () => {
    const out = await packApi.today();
    setPack(out.ok ? out.data : null);
  }, []);

  // Read again whenever the pack screens close (a pack may have been made or finished).
  useEffect(() => {
    if (packRoute === null) void load();
  }, [packRoute, load, refreshKey]);

  const done = !!pack?.doneAt;
  const eyebrow = done ? 'DONE FOR TODAY' : "TODAY'S PACK";
  const title = pack ? (done ? 'See how you did' : `${pack.minutes} min`) : 'What did you learn today?';
  const sub = pack
    ? pack.topics.map((t) => t.title).join(' · ') || pack.title
    : 'Snap your notebook or pick the topics';

  return (
    <PressScale
      onPress={() => openPack(pack ? { name: 'pack', packId: pack.id, step: done ? 'done' : undefined } : { name: 'learned' })}
      accessibilityRole="button"
      accessibilityLabel={pack ? `Today's pack, ${title}` : 'What did you learn today?'}
      containerStyle={style}
      style={s.card}
    >
      <Sheen fill={SHEEN.sun} radius={24} />
      <View style={s.icon}>
        {pack ? <Sparkle size={30} color={look.navy} /> : <Art name="camera" size={30} color={look.navy} strokeWidth={1.8} />}
      </View>
      <View style={s.text}>
        <Text style={s.eyebrow}>{eyebrow}</Text>
        <Text style={s.title} numberOfLines={2}>
          {pack === undefined ? ' ' : title}
        </Text>
        <Text style={s.sub} numberOfLines={1}>
          {pack === undefined ? ' ' : sub}
        </Text>
      </View>
      <View style={s.play}>
        <Sheen fill={SHEEN.navy} radius={23} />
        <PlayMark size={14} color={look.sun} />
      </View>
    </PressScale>
  );
}

const s = StyleSheet.create({
  card: {
    minHeight: 88,
    borderRadius: 24,
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    boxShadow: '0 12px 24px rgba(240,170,30,0.25)',
  },
  icon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: { fontFamily: font.medium, fontSize: 11, lineHeight: 14, letterSpacing: 0.5, color: look.sunInk },
  title: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: look.navy },
  sub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: 'rgba(30,34,87,0.72)' },
  play: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
