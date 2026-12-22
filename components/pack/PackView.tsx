import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { PressScale, Rise } from '../home/homeMotion';
import { Pack, packChapter, PackSource } from '../../state/studyPack';
import { colors, look } from '../../theme';
import { card, CircleButton, ErrorNote, font, PlayMark, Sparkle, tint } from '../study/ui';
import { Art, ArtName, DoneTick, RowLine, TintSpinner, toneAt } from '../books/bookArt';
import { pagesLabel } from '../books/chapterStatus';
import { PackAlarmRow } from '../focus/PackAlarmRow';
import { focusIsLive, startFocus } from '../../state/focus';
import { recapMinutes, trickMinutes, vivaMinutes } from '../../state/prep';
import { VGlyph } from '../viva/vivaGlyphs';
import { PackNote } from '../../state/studyPack';

/**
 * Board PrepParts (was BPack): today's prep. A periwinkle hero with the
 * minutes, the sun "start with" card for the next part, the parts in a card
 * (Recap, Remember it, MCQs with old mistakes mixed in, Short answers, the
 * Viva call (board VivaPrep, 8 Dec); no row numbers, his 7 Dec ask), what it
 * was made from, and the study alarm's switch. Start also opens focus mode
 * (components/focus).
 */

export type PartKey = 'notes' | 'tricks' | 'mcq' | 'written' | 'viva';
export type PartState = 'ready' | 'building' | 'done' | 'failed' | 'none';

type Props = {
  topInset: number;
  bottomInset: number;
  pack: Pack;
  parts: Record<PartKey, PartState>;
  /** Recap's cards and Remember it's tricks (state/prep). */
  recap: PackNote[];
  trickCount: number;
  /** The prep's minutes: the pack's plus the tricks'. */
  minutes: number;
  mcqCount: number;
  /** Old mistakes mixed into the MCQs. */
  mistakeCount: number;
  /** How many levels the MCQs cover, once they're written. */
  mcqLevels: number | null;
  writtenCount: number;
  writtenMarksEach: number | null;
  /** The viva call's questions. */
  vivaCount: number;
  error: string | null;
  onClose: () => void;
  onOpen: (part: PartKey | 'done') => void;
};

export function PackView({
  topInset,
  bottomInset,
  pack,
  parts,
  recap,
  trickCount,
  minutes,
  mcqCount,
  mistakeCount,
  mcqLevels,
  writtenCount,
  writtenMarksEach,
  vivaCount,
  error,
  onClose,
  onOpen,
}: Props) {
  // One day of a chapter: "Day 2 of 3 · p. 7–12".
  const part = packChapter(pack)?.part ?? null;
  const day = part ? [part.of > 1 ? `Day ${part.no} of ${part.of}` : null, pagesLabel(part.from, part.to)].filter(Boolean).join(' · ') : null;
  const noteCount = recap.length;
  const topicCount = pack.topics.length;
  const writtenMinutes = writtenCount * 4;
  const order: PartKey[] = ['notes', 'tricks', 'mcq', 'written', 'viva'];
  const next = order.find((k) => parts[k] !== 'done' && parts[k] !== 'none') ?? null;
  const anyDone = order.some((k) => parts[k] === 'done');

  const startTitle =
    next === 'notes'
      ? `${noteCount} points to remember`
      : next === 'tricks'
        ? `${trickCount} ${trickCount === 1 ? 'trick' : 'tricks'} to remember`
        : next === 'mcq'
          ? `${mcqCount} questions`
          : next === 'written'
            ? `${writtenCount} short ${writtenCount === 1 ? 'answer' : 'answers'}`
            : next === 'viva'
              ? 'Viva call'
              : 'Done for today';
  const startMinutes =
    next === 'notes'
      ? recapMinutes(noteCount)
      : next === 'tricks'
        ? trickMinutes(trickCount)
        : next === 'mcq'
          ? mcqCount
          : next === 'written'
            ? writtenMinutes
            : next === 'viva'
              ? vivaMinutes(vivaCount)
              : null;

  const rows: { key: PartKey; art: ArtName | 'phone'; bg: string; ink: string; title: string; sub: string; minutes: number }[] = [
    {
      key: 'notes',
      art: 'notes',
      bg: look.butter,
      ink: colors.yellowText,
      title: 'Recap',
      sub: `${noteCount} ${noteCount === 1 ? 'point' : 'points'}${topicCount > 1 ? ` · ${topicCount} topics` : ''}`,
      minutes: recapMinutes(noteCount),
    },
  ];
  if (parts.tricks !== 'none') {
    rows.push({
      key: 'tricks',
      art: 'bulb',
      bg: look.peach,
      ink: look.peachInk,
      title: 'Remember it',
      sub: `${trickCount} ${trickCount === 1 ? 'trick' : 'tricks'}`,
      minutes: trickMinutes(trickCount),
    });
  }
  rows.push({
    key: 'mcq',
    art: 'list',
    bg: look.lavender,
    ink: tint.iconInk,
    title: 'MCQs',
    sub: `${mcqCount} questions${
      mistakeCount > 0
        ? ` · ${mistakeCount} ${mistakeCount === 1 ? 'mistake' : 'mistakes'}`
        : mcqLevels
          ? ` · ${mcqLevels} ${mcqLevels === 1 ? 'level' : 'levels'}`
          : ''
    }`,
    minutes: mcqCount,
  });
  if (parts.written !== 'none') {
    rows.push({
      key: 'written',
      art: 'pen',
      bg: look.blush,
      ink: look.blushInk,
      title: 'Short answers',
      sub: `${writtenCount} ${writtenCount === 1 ? 'question' : 'questions'}${writtenMarksEach ? ` · ${writtenMarksEach} marks each` : ''}`,
      minutes: writtenMinutes,
    });
  }
  if (parts.viva !== 'none' && vivaCount > 0) {
    rows.push({
      key: 'viva',
      art: 'phone',
      bg: look.sky,
      ink: look.skyInk,
      title: 'Viva',
      sub: `A call · ${vivaCount} ${vivaCount === 1 ? 'question' : 'questions'}`,
      minutes: vivaMinutes(vivaCount),
    });
  }

  return (
    <View style={s.flex}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 40 }} showsVerticalScrollIndicator={false}>
        <View style={[s.hero, { paddingTop: topInset + 20 }]}>
          <View style={s.rings} pointerEvents="none">
            <Svg width={240} height={240} viewBox="0 0 240 240">
              <Circle cx={120} cy={120} r={118} fill="#fff" opacity={0.07} />
              <Circle cx={120} cy={120} r={72} fill="#fff" opacity={0.06} />
            </Svg>
          </View>
          <View style={s.topb}>
            <CircleButton onPress={onClose} label="Back" glyph="back" tone="onColor" />
          </View>
          <View style={s.eyebrowRow}>
            <Sparkle size={18} color={look.sun} />
            <Text style={s.eyebrow}>TODAY'S PREP</Text>
          </View>
          <Text style={s.big} accessibilityRole="header">
            {minutes} min
          </Text>
          <Text style={s.topics} numberOfLines={2}>
            {pack.topics.map((t) => t.title).join(' · ') || pack.title}
          </Text>
          {day ? <Text style={s.day}>{day}</Text> : null}
        </View>

        <View style={s.sheet}>
          {error ? <ErrorNote text={error} style={{ marginBottom: 14 }} /> : null}

          <Rise>
            <PressScale
              onPress={() => {
                onOpen(next ?? 'done');
                // Start opens focus mode (board BFocus) over the part.
                if (next && !focusIsLive()) {
                  startFocus({ title: pack.topics.map((t) => t.title).join(', ') || pack.title, minutes, packId: pack.id });
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={next ? `Start ${startTitle}` : 'See how you did today'}
              style={s.start}
            >
              <View style={s.startIcon}>
                {next === 'viva' ? (
                  <VGlyph name="phone" size={30} color={look.navy} strokeWidth={1.8} />
                ) : (
                  <Art name={next === 'mcq' ? 'list' : next === 'written' ? 'pen' : next === 'tricks' ? 'bulb' : 'notes'} size={34} color={look.navy} strokeWidth={1.8} />
                )}
              </View>
              <View style={s.startText}>
                <Text style={s.startEyebrow}>{anyDone ? 'NEXT' : 'START WITH'}</Text>
                <Text style={s.startTitle} numberOfLines={1}>
                  {startTitle}
                </Text>
                {startMinutes !== null ? (
                  <Text style={s.startMin}>
                    {next === 'viva' ? `${vivaCount} ${vivaCount === 1 ? 'question' : 'questions'} · ${startMinutes} min` : `${startMinutes} min`}
                  </Text>
                ) : null}
              </View>
              <View style={s.startPlay}>
                {next && parts[next] === 'building' ? <TintSpinner size={16} color={look.sun} /> : <PlayMark size={14} color={look.sun} />}
              </View>
            </PressScale>
          </Rise>

          <Rise delay={60}>
            <View style={[card, s.steps]}>
              {rows.map((r, i) => (
                <PressScale key={r.key} onPress={() => onOpen(r.key)} accessibilityRole="button" to={0.98}>
                  <View style={s.step}>
                    {i === 0 ? null : <RowLine left={72} />}
                    <View style={[s.stepIcon, { backgroundColor: r.bg }]}>
                      {r.art === 'phone' ? <VGlyph name="phone" size={20} color={r.ink} strokeWidth={1.9} /> : <Art name={r.art} size={21} color={r.ink} />}
                    </View>
                    <View style={s.stepText}>
                      <Text style={s.stepTitle}>{r.title}</Text>
                      <Text style={s.stepSub}>{r.sub}</Text>
                    </View>
                    <PartEnd state={parts[r.key]} minutes={r.minutes} />
                  </View>
                </PressScale>
              ))}
            </View>
          </Rise>

          {pack.sources.length > 0 || mistakeCount > 0 ? (
            <Rise delay={120}>
              <Text style={s.lab}>Made from</Text>
              <View style={s.sources}>
                {pack.sources.map((src, i) => (
                  <SourceTag key={i} source={src} index={i} />
                ))}
                {mistakeCount > 0 ? (
                  <View style={[s.tag, { backgroundColor: look.lavender }]}>
                    <Text style={[s.tagText, { color: look.lavenderInk }]}>Your mistakes · {mistakeCount}</Text>
                  </View>
                ) : null}
              </View>
            </Rise>
          ) : null}

          <Rise delay={160}>
            <PackAlarmRow />
          </Rise>
        </View>
      </ScrollView>
    </View>
  );
}

function PartEnd({ state, minutes }: { state: PartState; minutes: number }) {
  if (state === 'done') return <DoneTick />;
  if (state === 'building') return <TintSpinner size={16} color={colors.muted} />;
  if (state === 'failed') return <Text style={[s.min, { color: colors.redText }]}>Retry</Text>;
  return <Text style={s.min}>{minutes} min</Text>;
}

function SourceTag({ source, index }: { source: PackSource; index: number }) {
  if (source.kind === 'notebook') {
    return (
      <View style={[s.tag, { backgroundColor: look.butter }]}>
        <Text style={[s.tagText, { color: look.butterInk }]}>
          Your notebook · {source.pages} {source.pages === 1 ? 'page' : 'pages'}
        </Text>
      </View>
    );
  }
  const tone = toneAt(index);
  const where = source.chapter ?? (source.pages.length ? `p. ${source.pages[0]}` : null);
  const label = [source.subject ?? source.title, where].filter(Boolean).join(' · ');
  return (
    <View style={[s.tag, { backgroundColor: tone.bg }]}>
      <Text style={[s.tagText, { color: tone.ink }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  hero: {
    backgroundColor: look.periwinkle,
    paddingHorizontal: 20,
    paddingBottom: 62,
    overflow: 'hidden',
  },
  rings: { position: 'absolute', right: -90, top: -80 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  eyebrow: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.85)',
  },
  big: {
    marginTop: 6,
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.6,
    color: '#FFFFFF',
  },
  topics: {
    marginTop: 6,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.85)',
  },
  day: {
    marginTop: 2,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.85)',
  },
  sheet: {
    marginTop: -38,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  start: {
    minHeight: 88,
    borderRadius: 24,
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    boxShadow: '0 12px 24px rgba(240,170,30,0.25)',
  },
  startIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { flex: 1, minWidth: 0, gap: 2 },
  startEyebrow: { fontFamily: font.medium, fontSize: 11, lineHeight: 14, letterSpacing: 0.5, color: look.sunInk },
  startTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: look.navy },
  startMin: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: 'rgba(30,34,87,0.72)' },
  startPlay: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  steps: { marginTop: 14, overflow: 'hidden' },
  step: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 16,
    paddingRight: 14,
  },
  stepIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flex: 1, minWidth: 0, gap: 1 },
  stepTitle: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  stepSub: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  min: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  lab: {
    marginTop: 22,
    marginBottom: 10,
    marginHorizontal: 2,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { height: 30, borderRadius: 15, paddingHorizontal: 10, justifyContent: 'center', maxWidth: '100%' },
  tagText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
});
