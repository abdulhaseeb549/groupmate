import { useEffect } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { PressScale, Rise, usePop } from '../home/homeMotion';
import { localIso } from '../../state/studyCall';
import { thisWeek } from '../../state/studyPack';
import { colors, look } from '../../theme';
import { BottomBar, card, ErrorNote, Flame, font, Glyph, Label, PrimaryButton, Twinkle } from '../study/ui';
import { Art, RowLine, TintSpinner } from '../books/bookArt';
import { Bee } from '../mascot/Bee';

/**
 * Board FDone: "Done for today". The minutes and scores, this week's
 * strip, and the slips to fix (a tap makes a short practice set on them).
 * The Done! bee jumps beside the headline.
 */

export type DoneSlip = { title: string; sub: string };

type Props = {
  topInset: number;
  bottomInset: number;
  minutes: number;
  mcq: { score: number; total: number } | null;
  written: { marks: number; total: number } | null;
  /** Days of this week with a finished pack (YYYY-MM-DD); null while loading. */
  weekDone: string[] | null;
  slips: DoneSlip[];
  /** Which slip's practice set is being written. */
  practising: number | null;
  error: string | null;
  onPractise: (index: number) => void;
  onFinish: () => void;
};

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function marks(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function PackDone({
  topInset,
  bottomInset,
  minutes,
  mcq,
  written,
  weekDone,
  slips,
  practising,
  error,
  onPractise,
  onFinish,
}: Props) {
  const tiles: { big: string; label: string }[] = [{ big: String(minutes), label: minutes === 1 ? 'minute' : 'minutes' }];
  if (mcq && mcq.total > 0) tiles.push({ big: `${mcq.score}/${mcq.total}`, label: 'MCQs' });
  if (written && written.total > 0) tiles.push({ big: `${marks(written.marks)}/${marks(written.total)}`, label: 'marks' });

  const days = thisWeek();
  const today = localIso();
  // Today counts as done here even before the save comes back.
  const done = new Set([...(weekDone ?? []), today]);
  const doneCount = days.filter((d) => done.has(d)).length;

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 120 }} showsVerticalScrollIndicator={false}>
        <View style={[s.hero, { paddingTop: topInset + 56 }]}>
          <View style={s.rings} pointerEvents="none">
            <Svg width={260} height={260} viewBox="0 0 260 260">
              <Circle cx={130} cy={130} r={128} fill="#fff" opacity={0.07} />
              <Circle cx={130} cy={130} r={80} fill="#fff" opacity={0.06} />
            </Svg>
          </View>
          <Twinkle size={22} color={look.sun} style={{ position: 'absolute', right: 150, top: topInset + 40 }} />
          <Twinkle size={14} color="#FFFFFF" delay={700} style={{ position: 'absolute', right: 158, top: topInset + 104 }} />
          <Twinkle size={12} color={look.sun} delay={1300} style={{ position: 'absolute', right: 16, top: topInset + 22 }} />
          <Bee pose="done" size={116} style={{ position: 'absolute', right: 24, top: topInset + 30 }} />

          <Rise>
            <Text style={s.h1} accessibilityRole="header">
              Done for{'\n'}today
            </Text>
          </Rise>
          <View style={s.tiles}>
            {tiles.map((t, i) => (
              <Rise key={t.label} delay={200 + i * 100} style={s.tileWrap}>
                <View style={s.tile}>
                  <Text style={s.tileBig} numberOfLines={1} adjustsFontSizeToFit>
                    {t.big}
                  </Text>
                  <Text style={s.tileLabel}>{t.label}</Text>
                </View>
              </Rise>
            ))}
          </View>
        </View>

        <View style={s.sheet}>
          {error ? <ErrorNote text={error} style={{ marginBottom: 14 }} /> : null}

          <View style={[card, s.week]}>
            <View style={s.weekHead}>
              <View style={s.weekLead}>
                <Flame size={16} />
                <Text style={s.weekBig}>
                  {doneCount} {doneCount === 1 ? 'day' : 'days'}
                </Text>
              </View>
              <Text style={s.weekSub}>this week</Text>
            </View>
            <View style={s.days}>
              {days.map((d, i) => (
                <View key={d} style={s.day} accessibilityLabel={`${LETTERS[i]}${done.has(d) ? ', done' : ''}`}>
                  {d === today ? (
                    <TodayDot />
                  ) : done.has(d) ? (
                    <View style={[s.dot, s.dotDone]}>
                      <Glyph name="check" size={13} color="#FFFFFF" strokeWidth={3.2} />
                    </View>
                  ) : (
                    <View style={[s.dot, s.dotEmpty]} />
                  )}
                  <Text style={s.dayLetter}>{LETTERS[i]}</Text>
                </View>
              ))}
            </View>
          </View>

          {slips.length > 0 ? (
            <>
              <Label right={<Text style={s.labRight}>come back tomorrow</Text>}>
                {`${slips.length} ${slips.length === 1 ? 'slip' : 'slips'} to fix`}
              </Label>
              <View style={[card, s.list]}>
                {slips.map((slip, i) => (
                  <PressScale
                    key={i}
                    onPress={() => onPractise(i)}
                    disabled={practising !== null}
                    accessibilityRole="button"
                    accessibilityLabel={`Practise ${slip.title}`}
                    to={0.98}
                  >
                    <View style={s.row}>
                      {i === 0 ? null : <RowLine left={70} />}
                      <View style={s.rowIcon}>
                        <Art name="target" size={20} color="#E95B57" />
                      </View>
                      <View style={s.rowText}>
                        <Text style={s.rowTitle} numberOfLines={2}>
                          {slip.title}
                        </Text>
                        <Text style={s.rowSub} numberOfLines={1}>
                          {slip.sub}
                        </Text>
                      </View>
                      {practising === i ? (
                        <TintSpinner size={16} color={colors.muted} />
                      ) : (
                        <Glyph name="chevronRight" size={18} color="#ABA7B6" />
                      )}
                    </View>
                  </PressScale>
                ))}
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>

      <BottomBar bottomInset={bottomInset}>
        <PrimaryButton label="Finish" onPress={onFinish} style={s.flex} />
      </BottomBar>
    </View>
  );
}

/** Today's circle: sun with a navy tick that pops in. */
function TodayDot() {
  const { scale, pop } = usePop();
  useEffect(() => {
    const t = setTimeout(pop, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View style={[s.dot, s.dotToday, { transform: [{ scale }] }]}>
      <Glyph name="check" size={14} color={look.navy} strokeWidth={3.4} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  hero: { backgroundColor: look.periwinkle, paddingHorizontal: 20, paddingBottom: 62, overflow: 'hidden' },
  rings: { position: 'absolute', right: -90, top: -90 },
  h1: { fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: '#FFFFFF' },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 20 },
  tileWrap: { flex: 1 },
  tile: {
    height: 84,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 12,
    paddingHorizontal: 13,
    justifyContent: 'space-between',
  },
  tileBig: { fontFamily: font.semiBold, fontSize: 18, lineHeight: 23, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  tileLabel: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: 'rgba(255,255,255,0.85)' },
  sheet: {
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  week: { paddingVertical: 14, paddingHorizontal: 16 },
  weekHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekLead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  weekBig: { fontFamily: font.semiBold, fontSize: 18, lineHeight: 23, color: colors.ink },
  weekSub: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  day: { alignItems: 'center', gap: 6 },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: look.navy },
  dotToday: { backgroundColor: look.sun, boxShadow: '0 8px 16px rgba(255,205,77,0.4)' },
  dotEmpty: { borderWidth: 1.5, borderColor: '#D9D5E3' },
  dayLetter: { fontFamily: font.regular, fontSize: 11, lineHeight: 14, color: '#8E8A99' },
  labRight: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  list: { overflow: 'hidden' },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 14 },
  rowIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FFF0EF', alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowSub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted },
});
