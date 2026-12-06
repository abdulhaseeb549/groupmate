import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Difficulty, QuestionLevel } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { font, Glyph, GlyphName, scoreTone } from '../study/ui';
import { KeyTone, mix } from './KeyPoints';

/**
 * A chapter's MCQs and Written tabs: the set as a lipped tile in the
 * subject's colour (the last score on a ring, or the set's mark when it isn't
 * tried yet) and, for MCQs, a map of the set by level. The questions
 * themselves only show once the set starts.
 */

export function SetHero({
  tone,
  icon,
  title,
  meta,
  got,
  outOf,
}: {
  tone: KeyTone;
  icon: GlyphName;
  title: string;
  meta: string | null;
  got: number | null;
  outOf: number | null;
}) {
  const has = got != null && outOf != null && outOf > 0;
  const t = has ? scoreTone(got!, outOf!) : null;
  const top = mix(tone.pale, '#FFFFFF', 0.55);
  const lip = mix(tone.strong, tone.pale, 0.25);
  const r = 31;
  const c = 2 * Math.PI * r;
  const share = has ? Math.max(0, Math.min(1, got! / outOf!)) : 0;
  return (
    <View
      style={[h.hero, { boxShadow: `0 3px 0 ${lip}, 0 10px 22px rgba(28,22,51,0.07)` }]}
      accessible
      accessibilityLabel={[title, meta, has ? `Last score ${got} of ${outOf}` : 'Not tried yet'].filter(Boolean).join('. ')}
    >
      <LinearGradient colors={[top, tone.pale]} style={h.heroFill}>
        <View style={h.ring}>
          {has && t ? (
            <>
              <Svg width={76} height={76} viewBox="0 0 76 76" style={h.ringSvg}>
                <Circle cx={38} cy={38} r={r} stroke={look.field} strokeWidth={5} fill="none" />
                <Circle
                  cx={38}
                  cy={38}
                  r={r}
                  stroke={t.dot}
                  strokeWidth={5}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${c} ${c}`}
                  strokeDashoffset={c * (1 - share)}
                  transform="rotate(-90 38 38)"
                />
              </Svg>
              <Text style={h.ringNum}>
                {got}
                <Text style={h.ringOf}>/{outOf}</Text>
              </Text>
            </>
          ) : (
            <Glyph name={icon} size={26} color={tone.ink} strokeWidth={1.9} />
          )}
        </View>
        <View style={h.heroText}>
          <Text style={h.title}>{title}</Text>
          {meta ? <Text style={[h.meta, { color: tone.ink }]}>{meta}</Text> : null}
          <View style={[h.chip, { backgroundColor: t ? t.bg : 'rgba(255,255,255,0.92)' }]}>
            <Text style={[h.chipText, { color: t ? t.fg : tone.ink }]}>{t ? `Last time · ${t.word}` : 'Not tried yet'}</Text>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const LEVELS: { key: QuestionLevel; label: string; bars: number }[] = [
  { key: 'remember', label: 'Remember', bars: 1 },
  { key: 'understand', label: 'Understand', bars: 2 },
  { key: 'apply', label: 'Apply', bars: 3 },
];

/** "3 Remember · 1 Understand · 1 Apply", with the level bars. Null for sets without levels. */
export function LevelMix({ levels }: { levels: (QuestionLevel | null | undefined)[] }) {
  const counts = LEVELS.map((l) => ({ ...l, n: levels.filter((x) => x === l.key).length })).filter((l) => l.n > 0);
  if (counts.length === 0) return null;
  return (
    <View style={h.mix}>
      {counts.map((l) => (
        <View key={l.key} style={h.mixChip} accessible accessibilityLabel={`${l.n} ${l.label}`}>
          <View style={h.bars}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[h.bar, { backgroundColor: i < l.bars ? look.navy : '#E4E1EE' }]} />
            ))}
          </View>
          <Text style={h.mixNum}>{l.n}</Text>
          <Text style={h.mixText}>{l.label}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The set before it starts: a numbered tile per question with its level's
 * bars, and the count of each level under them. Never the questions
 * themselves: they stay unseen until the test begins.
 */
export function SetMap({ tone, levels }: { tone: KeyTone; levels: (QuestionLevel | null | undefined)[] }) {
  const { width } = useWindowDimensions();
  const n = levels.length;
  if (n === 0) return null;
  // Even rows: up to six a row for a short set (5 → 5, 10 → 5 + 5), eight
  // for a long one (20 → 7 + 7 + 6, 30 → 8 + 8 + 8 + 6), smaller tiles.
  const long = n > 12;
  const rows = Math.ceil(n / (long ? 8 : 6));
  const cols = Math.ceil(n / rows);
  const gap = long ? 8 : 10;
  const inner = Math.min(width, 520) - 40 - 32;
  const tile = Math.min(64, Math.floor((inner - (cols - 1) * gap) / cols));
  const height = n <= 6 ? 60 : long ? 42 : 52;
  const bars = (level: QuestionLevel | null | undefined) => LEVELS.find((l) => l.key === level)?.bars ?? 0;
  return (
    <View style={h.paper}>
      <View style={[h.map, { gap }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {levels.map((level, i) => (
          <View key={i} style={[h.tile, { width: tile, height, backgroundColor: tone.pale }, long && h.tileLong]}>
            <Text style={[h.tileNo, long && h.tileNoLong, { color: tone.ink }]}>{String(i + 1).padStart(2, '0')}</Text>
            <View style={h.bars}>
              {[0, 1, 2].map((b) => (
                <View key={b} style={[h.bar, long && h.barLong, { backgroundColor: b < bars(level) ? look.navy : '#FFFFFF' }]} />
              ))}
            </View>
          </View>
        ))}
      </View>
      {levels.some((l) => l) ? (
        <View style={h.legend}>
          <LevelMix levels={levels} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The MCQs and Written tabs' colour: the app's lavender, not the subject's.
 * On a test a pink or red card reads as "wrong"; red stays for wrong answers.
 */
export const QUIZ_TONE: KeyTone = { strong: look.periwinkle, pale: look.lavender, ink: look.lavenderInk };

export const SET_SIZES = [5, 10, 20, 30];

const DIFFICULTY: { key: Difficulty; label: string; bars: number }[] = [
  { key: 'easy', label: 'Easy', bars: 1 },
  { key: 'medium', label: 'Medium', bars: 2 },
  { key: 'hard', label: 'Hard', bars: 3 },
];

export function difficultyWord(d: Difficulty): string {
  return DIFFICULTY.find((x) => x.key === d)?.label ?? 'Medium';
}

/**
 * The levels a set of `size` gets at `difficulty`: study-pack's mix (6 Dec),
 * easy first. The map shows it before the set is made.
 */
export function plannedLevels(size: number, difficulty: Difficulty): QuestionLevel[] {
  let remember: number;
  let understand: number;
  let apply: number;
  if (difficulty === 'easy') {
    understand = Math.round(size * 0.35);
    remember = size - understand;
    apply = 0;
  } else if (difficulty === 'hard') {
    understand = Math.round(size * 0.35);
    apply = size - understand;
    remember = 0;
  } else {
    remember = Math.max(1, Math.round(size * 0.3));
    apply = Math.max(1, Math.round(size * 0.3));
    understand = Math.max(1, size - remember - apply);
  }
  const out: QuestionLevel[] = [];
  for (let i = 0; i < remember; i++) out.push('remember');
  for (let i = 0; i < understand; i++) out.push('understand');
  for (let i = 0; i < apply; i++) out.push('apply');
  return out.slice(0, size);
}

/** Make your own set: how many questions, how hard. The chosen one is navy. */
export function SetBuilder({
  sizes,
  size,
  difficulty,
  onSize,
  onDifficulty,
}: {
  sizes: number[];
  size: number;
  difficulty: Difficulty;
  onSize: (n: number) => void;
  onDifficulty: (d: Difficulty) => void;
}) {
  return (
    <View style={h.paper}>
      <View style={h.pickRow}>
        <Text style={h.pickLabel}>Questions</Text>
        <View style={h.seg} accessibilityRole="radiogroup" accessibilityLabel="How many questions">
          {sizes.map((n) => {
            const on = n === size;
            return (
              <Pressable
                key={n}
                onPress={() => onSize(n)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${n} questions`}
                style={({ pressed }) => [h.segItem, on && h.segOn, pressed && !on && h.segPressed]}
              >
                <Text style={[h.segText, on && h.segTextOn]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={[h.pickRow, h.pickGap]}>
        <Text style={h.pickLabel}>Level</Text>
        <View style={h.seg} accessibilityRole="radiogroup" accessibilityLabel="How hard">
          {DIFFICULTY.map((d) => {
            const on = d.key === difficulty;
            return (
              <Pressable
                key={d.key}
                onPress={() => onDifficulty(d.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={d.label}
                style={({ pressed }) => [h.segItem, h.segWide, on && h.segOn, pressed && !on && h.segPressed]}
              >
                <View style={h.bars}>
                  {[0, 1, 2].map((b) => (
                    <View
                      key={b}
                      style={[h.bar, { backgroundColor: b < d.bars ? (on ? look.sun : look.navy) : on ? 'rgba(255,255,255,0.3)' : '#D9D6E3' }]}
                    />
                  ))}
                </View>
                <Text style={[h.segText, on && h.segTextOn]}>{d.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const h = StyleSheet.create({
  hero: { borderRadius: 24 },
  heroFill: { borderRadius: 24, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 },
  ring: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  ringSvg: { position: 'absolute', top: 0, left: 0 },
  ringNum: { fontFamily: font.semiBold, fontSize: 20, lineHeight: 24, color: colors.ink, fontVariant: ['tabular-nums'] },
  ringOf: { fontFamily: font.medium, fontSize: 12.5, color: colors.muted },
  heroText: { flex: 1, minWidth: 0, gap: 4, alignItems: 'flex-start' },
  title: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16 },
  chip: { marginTop: 4, height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  chipText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  mix: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mixChip: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { width: 3.5, height: 10, borderRadius: 2 },
  mixNum: { fontFamily: font.semiBold, fontSize: 13, lineHeight: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  mixText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  paper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    boxShadow: '0 10px 26px rgba(28,22,51,0.07), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  map: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 6 },
  tileLong: { borderRadius: 12, gap: 4 },
  tileNo: { fontFamily: font.semiBold, fontSize: 14, lineHeight: 18, fontVariant: ['tabular-nums'] },
  tileNoLong: { fontSize: 12, lineHeight: 15 },
  barLong: { width: 3, height: 8 },
  legend: { marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickGap: { marginTop: 12 },
  pickLabel: { width: 72, fontFamily: font.medium, fontSize: 13.5, lineHeight: 18, color: colors.ink },
  seg: { flex: 1, flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: look.field },
  segItem: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  segWide: { paddingHorizontal: 4 },
  segOn: { backgroundColor: look.navy, boxShadow: '0 4px 10px rgba(30,34,87,0.22)' },
  segPressed: { backgroundColor: 'rgba(30,34,87,0.06)' },
  segText: { fontFamily: font.medium, fontSize: 13.5, lineHeight: 18, color: colors.ink, fontVariant: ['tabular-nums'] },
  segTextOn: { color: '#FFFFFF' },
});
