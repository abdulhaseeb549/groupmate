import { StyleSheet, Text, View } from 'react-native';
import { Rise } from '../home/homeMotion';
import { font, Glyph } from '../study/ui';
import { ChapterRevision, RevisionDay } from '../../state/revision';
import { colors, look } from '../../theme';
import { RevisionRoad } from './RevisionRoad';

/**
 * The result of a chapter's test (QuizResult's body): the revision road with
 * today's stop ticked, a dot per answer, and each question missed with your
 * pick, the right answer, why, and the book page.
 */

export type ReviewItem = {
  prompt: string;
  choices: string[];
  correctIndex: number;
  picked: number | null;
  explanation: string;
  source: string | null;
};

export function TestReview({
  items,
  revision,
  revisedDay,
}: {
  items: ReviewItem[];
  /** Shown when this test was the revision due. */
  revision: ChapterRevision | null;
  revisedDay: RevisionDay | null;
}) {
  const right = items.filter((r) => r.picked === r.correctIndex).length;
  const missed = items.map((r, i) => ({ ...r, n: i + 1 })).filter((r) => r.picked !== r.correctIndex);
  const few = items.length <= 6;

  return (
    <View>
      {revision && revisedDay ? (
        <Rise delay={120}>
          <View style={[t.card, t.roadCard]}>
            <View style={t.head}>
              <Text style={t.title} accessibilityRole="header">
                Revision
              </Text>
              <View style={t.done}>
                <Glyph name="check" size={13} color={colors.mintText} strokeWidth={2.8} />
                <Text style={t.doneText}>Day {revisedDay} done</Text>
              </View>
            </View>
            <View style={t.road}>
              <RevisionRoad revision={revision} />
            </View>
          </View>
        </Rise>
      ) : null}

      <Rise delay={170}>
        <View style={[t.lab, revision && revisedDay ? t.labGap : null]}>
          <Text style={t.h2} accessibilityRole="header">
            Your answers
          </Text>
          <Text style={t.cnt}>
            {right} of {items.length} right
          </Text>
        </View>
        <View style={[t.card, t.strip, few ? t.stripFew : t.stripMany]}>
          {items.map((r, i) => {
            const ok = r.picked === r.correctIndex;
            return (
              <View
                key={i}
                style={t.dotCol}
                accessible
                accessibilityLabel={`Question ${i + 1}, ${ok ? 'right' : r.picked === null ? 'not answered' : 'wrong'}`}
              >
                <View style={[t.dot, !few && t.dotSmall, { backgroundColor: ok ? look.mintPale : colors.redSoft }]}>
                  <Glyph name={ok ? 'check' : 'close'} size={few ? 19 : 16} color={ok ? colors.mintText : colors.redText} strokeWidth={2.6} />
                </View>
                <Text style={t.dotNo}>{i + 1}</Text>
              </View>
            );
          })}
        </View>
      </Rise>

      {missed.length > 0 ? (
        <Rise delay={220}>
          <View style={[t.lab, t.labGap]}>
            <Text style={t.h2} accessibilityRole="header">
              What you missed
            </Text>
          </View>
          <View style={t.list}>
            {missed.map((m) => {
              const pick = m.picked !== null ? m.choices[m.picked] : undefined;
              return (
                <View key={m.n} style={[t.card, t.miss]}>
                  <View style={t.qTag}>
                    <Text style={t.qTagText}>Question {m.n}</Text>
                  </View>
                  <Text style={t.prompt}>{m.prompt.trim()}</Text>
                  <View style={t.answers}>
                    {pick !== undefined ? (
                      <View style={[t.ans, { backgroundColor: colors.redSoft }]} accessible accessibilityLabel={`Your answer: ${pick}`}>
                        <View style={t.ansIcon}>
                          <Glyph name="close" size={13} color={colors.redText} strokeWidth={2.8} />
                        </View>
                        <Text style={[t.ansText, { color: colors.redText }]}>{pick}</Text>
                      </View>
                    ) : null}
                    <View
                      style={[t.ans, { backgroundColor: look.mintPale }]}
                      accessible
                      accessibilityLabel={`Right answer: ${m.choices[m.correctIndex] ?? ''}`}
                    >
                      <View style={t.ansIcon}>
                        <Glyph name="check" size={13} color={colors.mintText} strokeWidth={2.8} />
                      </View>
                      <Text style={[t.ansText, { color: colors.mintText }]}>{m.choices[m.correctIndex]}</Text>
                    </View>
                  </View>
                  {m.explanation.trim() ? <Text style={t.why}>{m.explanation.trim()}</Text> : null}
                  {m.source ? (
                    <View style={t.src}>
                      <Glyph name="book" size={14} color={SRC_INK} strokeWidth={2} />
                      <Text style={t.srcText} numberOfLines={1}>
                        {m.source}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Rise>
      ) : null}
    </View>
  );
}

/** Board-only colours. */
const SRC_INK = '#4A4757';
const KP_INK = '#2A2836';

const t = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  roadCard: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  done: {
    height: 28,
    paddingLeft: 9,
    paddingRight: 11,
    borderRadius: 14,
    backgroundColor: look.mintPale,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  doneText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: colors.mintText },
  road: { marginTop: 10 },
  lab: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginHorizontal: 2, marginBottom: 10 },
  labGap: { marginTop: 20 },
  h2: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  cnt: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  strip: { paddingVertical: 14, paddingHorizontal: 18, flexDirection: 'row' },
  stripFew: { justifyContent: 'space-between' },
  stripMany: { flexWrap: 'wrap', gap: 12 },
  dotCol: { alignItems: 'center', gap: 6 },
  dot: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  dotSmall: { width: 40, height: 40, borderRadius: 20 },
  dotNo: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  list: { gap: 12 },
  miss: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  qTag: { alignSelf: 'flex-start', height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: look.field, justifyContent: 'center' },
  qTagText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: SRC_INK },
  prompt: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, color: KP_INK },
  answers: { gap: 8 },
  ans: { minHeight: 44, paddingVertical: 10, paddingLeft: 10, paddingRight: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  ansIcon: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  ansText: { flex: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  why: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 20, color: SRC_INK },
  src: {
    alignSelf: 'flex-start',
    height: 30,
    paddingLeft: 9,
    paddingRight: 11,
    borderRadius: 15,
    backgroundColor: '#F4F2F8',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  srcText: { flexShrink: 1, fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: SRC_INK },
});
