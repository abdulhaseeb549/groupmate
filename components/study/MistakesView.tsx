import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { NAV_HEIGHT, navBottom } from '../BottomNav';
import { PressScale, Rise } from '../home/homeMotion';
import { loadMistakes, Mistake, mistakeState, RETEST_SIZE, whenGroup } from '../../state/mistakes';
import { ExtractedQuestion } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { CircleButton, ErrorNote, font, PrimaryButton, tint } from './ui';
import { useRecordScreen } from '../../state/appEvents';

/**
 * Board PrepMistakes (his pick 8 Dec): the Mistakes notebook, a page under
 * the Study tab. Every MCQ still open (state/mistakes), a chip per subject,
 * the Redo card (the newest ten, played as a set: each answer is saved,
 * so two rights take a mistake out), then the mistakes by day: what was
 * picked, the right answer, why, and where it is in the book.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  onBack: () => void;
  /** Redo: these questions as a set. */
  onRetest: (questions: ExtractedQuestion[]) => void;
  /** With no mistakes: to Questions. */
  onPractise: () => void;
};

/** The quiz clock gives 40 s a question (StudyScreen's SECONDS_PER_QUESTION). */
const retestMinutes = (n: number) => Math.max(1, Math.ceil((n * 40) / 60));

const ICON = {
  redo: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4',
  play: 'M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'm5.5 12.5 4 4 9-9',
  book: 'M12 6.5c-2-1.6-4.8-2.2-8-2v13c3.2-.2 6 .4 8 2 2-1.6 4.8-2.2 8-2v-13c-3.2-.2-6 .4-8 2zM12 6.5v13',
};

function Icon({ d, size, color, sw = 2, fill = false }: { d: string; size: number; color: string; sw?: number; fill?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={d}
        fill={fill ? color : 'none'}
        stroke={fill ? 'none' : color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MistakesView({ topInset, bottomInset, onBack, onRetest, onPractise }: Props) {
  useRecordScreen('mistakes');
  const [list, setList] = useState<Mistake[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    void loadMistakes().then((out) => {
      if (!alive.current) return;
      if (out.ok) setList(out.data);
      else {
        setError(out.error);
        setList([]);
      }
    });
    return () => {
      alive.current = false;
    };
  }, []);

  // The chips: All, then each subject with how many it has, most first.
  const subjects = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of list ?? []) if (m.subject) counts.set(m.subject, (counts.get(m.subject) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  }, [list]);

  const shown = useMemo(() => (list ?? []).filter((m) => !subject || m.subject === subject), [list, subject]);

  // Newest miss first, by day.
  const groups = useMemo(() => {
    const out: { label: string; items: Mistake[] }[] = [];
    for (const m of shown) {
      const label = whenGroup(m.missedAt);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(m);
      else out.push({ label, items: [m] });
    }
    return out;
  }, [shown]);

  const retest = shown.slice(0, RETEST_SIZE).map((m) => m.question);
  const total = list?.length ?? 0;

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: topInset + 20, paddingBottom: navBottom(bottomInset) + NAV_HEIGHT + 24 }]}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar style="dark" />
      <Rise>
        <View style={styles.head}>
          <CircleButton onPress={onBack} label="Back to Study" glyph="back" />
          <Text style={styles.h1} accessibilityRole="header" numberOfLines={1}>
            Mistakes
            {total > 0 ? <Text style={styles.count}> {total}</Text> : null}
          </Text>
        </View>

        {subjects.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chips}
            accessibilityRole="tablist"
            accessibilityLabel="Subject"
          >
            {[{ name: null as string | null, label: 'All', count: total }, ...subjects.map((s) => ({ name: s.name, label: s.name, count: s.count }))].map(
              (c) => {
                const on = c.name === subject;
                return (
                  <Pressable
                    key={c.label}
                    onPress={() => setSubject(c.name)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${c.label}, ${c.count}`}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>
                      {c.label} <Text style={on ? styles.chipCountOn : styles.chipCount}>{c.count}</Text>
                    </Text>
                  </Pressable>
                );
              }
            )}
          </ScrollView>
        ) : null}
      </Rise>

      {error ? <ErrorNote text={error} style={styles.errorGap} /> : null}

      {list === null ? (
        <ActivityIndicator color={colors.purple} style={styles.loading} />
      ) : shown.length === 0 ? (
        error ? null : (
          <>
            <Text style={styles.none}>No mistakes yet</Text>
            <PrimaryButton label="Practise questions" onPress={onPractise} style={styles.noneGo} />
          </>
        )
      ) : (
        <>
          <Rise delay={40}>
            <PressScale
              onPress={() => onRetest(retest)}
              accessibilityRole="button"
              accessibilityLabel={`Redo ${retest.length} of your mistakes, ${retestMinutes(retest.length)} minutes`}
              style={styles.retestShadow}
            >
              <LinearGradient colors={['#F3F2FF', look.lavender]} style={styles.retest}>
                <View style={styles.retestIcon}>
                  <Icon d={ICON.redo} size={30} color={look.lavenderInk} />
                </View>
                <View style={styles.retestText}>
                  <Text style={styles.retestEyebrow}>REDO</Text>
                  <Text style={styles.retestTitle}>
                    {retest.length === 1 ? '1 of your mistakes' : `${retest.length} of your mistakes`}
                  </Text>
                  <Text style={styles.retestSub}>{retestMinutes(retest.length)} min</Text>
                </View>
                <View style={styles.play}>
                  <Icon d={ICON.play} size={14} color={look.lavender} fill />
                </View>
              </LinearGradient>
            </PressScale>
          </Rise>

          {groups.map((g, gi) => (
            <Rise key={g.label} delay={60 + Math.min(gi, 4) * 20}>
              <Text style={styles.lab} accessibilityRole="header">
                {g.label}
              </Text>
              <View style={styles.cards}>
                {g.items.map((m) => (
                  <MistakeCard key={m.question.id ?? m.question.prompt} mistake={m} />
                ))}
              </View>
            </Rise>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function MistakeCard({ mistake }: { mistake: Mistake }) {
  const q = mistake.question;
  const state = mistakeState(mistake);
  const tag = [mistake.subject, mistake.topic].filter(Boolean).join(' · ');
  const picked = mistake.picked !== null ? q.choices[mistake.picked] : null;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        {tag ? (
          <View style={styles.tag}>
            <Text style={styles.tagText} numberOfLines={1}>
              {tag}
            </Text>
          </View>
        ) : (
          <View />
        )}
        <View style={styles.state}>
          <View style={[styles.dot, { backgroundColor: state.good ? colors.green : colors.red }]} />
          <Text style={styles.stateText}>{state.label}</Text>
        </View>
      </View>
      <Text style={styles.prompt}>{q.prompt}</Text>
      <View style={styles.answers}>
        {picked ? <Answer ok={false} text={picked} /> : null}
        <Answer ok text={q.choices[q.correctIndex] ?? ''} />
      </View>
      {q.explanation?.trim() ? <Text style={styles.why}>{q.explanation.trim()}</Text> : null}
      {q.sourceLabel ? (
        <View style={styles.chipsRow}>
          <View style={styles.source}>
            <Icon d={ICON.book} size={14} color={TAG_INK} />
            <Text style={styles.sourceText} numberOfLines={1}>
              {q.sourceLabel}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Answer({ ok, text }: { ok: boolean; text: string }) {
  const ink = ok ? colors.mintText : colors.redText;
  return (
    <View
      style={[styles.answer, { backgroundColor: ok ? look.mintPale : colors.redSoft }]}
      accessible
      accessibilityLabel={`${ok ? 'Right answer' : 'You picked'}: ${text}`}
    >
      <View style={styles.answerMark}>
        <Icon d={ok ? ICON.check : ICON.x} size={13} color={ink} sw={2.8} />
      </View>
      <Text style={[styles.answerText, { color: ink }]}>{text}</Text>
    </View>
  );
}

const TAG_INK = '#4A4757';

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  h1: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  count: { fontFamily: font.displayBold, color: tint.count },
  // Full width under the head: the chips run to the screen's edge.
  chipsScroll: { marginTop: 18, marginHorizontal: -20 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 12, marginBottom: -12 },
  chip: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1px #ECEAF0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.purple, boxShadow: '0 8px 18px rgba(108,76,232,0.28)' },
  chipText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: '#3C3A47' },
  chipTextOn: { color: '#FFFFFF' },
  chipCount: { color: '#9A97A8' },
  chipCountOn: { color: 'rgba(255,255,255,0.72)' },
  errorGap: { marginTop: 16 },
  loading: { marginTop: 40 },
  noneGo: { marginTop: 20 },
  none: { marginTop: 32, textAlign: 'center', fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
  retestShadow: {
    marginTop: 20,
    borderRadius: 24,
    boxShadow: '0 12px 24px rgba(63,68,184,0.12), 0 0 0 0.5px rgba(63,68,184,0.08)',
  },
  retest: { minHeight: 88, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  retestIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retestText: { flex: 1, minWidth: 0, gap: 2 },
  retestEyebrow: { fontFamily: font.medium, fontSize: 11, lineHeight: 14, letterSpacing: 0.5, color: look.lavenderInk },
  retestTitle: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: look.navy },
  retestSub: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: 'rgba(30,34,87,0.72)' },
  play: { width: 46, height: 46, borderRadius: 23, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' },
  lab: { marginTop: 22, marginBottom: 10, marginHorizontal: 2, fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: '#15151A' },
  cards: { gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tag: { flexShrink: 1, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: look.field, justifyContent: 'center' },
  tagText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: TAG_INK },
  state: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  stateText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: '#6A6780' },
  prompt: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, color: '#2A2836' },
  answers: { gap: 8 },
  answer: {
    minHeight: 44,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  answerMark: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  answerText: { flex: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  why: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 20, color: TAG_INK },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  source: {
    maxWidth: '100%',
    height: 30,
    paddingLeft: 9,
    paddingRight: 11,
    borderRadius: 15,
    backgroundColor: '#F4F2F8',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sourceText: { flexShrink: 1, fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: TAG_INK },
});
