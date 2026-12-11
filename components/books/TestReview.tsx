import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressScale, Rise } from '../home/homeMotion';
import { ErrorNote, font, Glyph } from '../study/ui';
import { explainMiss, MissExplained } from '../../state/explainMiss';
import { ChapterRevision, RevisionDay } from '../../state/revision';
import { colors, look } from '../../theme';
import { RevisionRoad } from './RevisionRoad';

/**
 * The result of a chapter's test, and of any Study quiz or Daily review
 * (QuizResult's body): the revision road with today's stop ticked (a
 * chapter's test only), a dot per answer, and each question missed with your
 * pick, the right answer, why, and the book page. Under each one: Open page
 * (the student's book at that page) and Explain (why, in steps, and a
 * memory trick; one of the day's asks).
 */

export type ReviewItem = {
  prompt: string;
  choices: string[];
  correctIndex: number;
  picked: number | null;
  explanation: string;
  source: string | null;
  /** Why each wrong option is tempting (the question's detail.slips; "" for the right one). */
  slips?: string[] | null;
  /** The student's own book and page the answer is on; absent for a notebook page. */
  bookId?: string | null;
  page?: number | null;
};

export function TestReview({
  items,
  revision,
  revisedDay,
  onOpenPage,
  canOpen,
  explain = true,
  missedNote,
}: {
  items: ReviewItem[];
  /** Shown when this test was the revision due. */
  revision: ChapterRevision | null;
  revisedDay: RevisionDay | null;
  /** Open page under a missed question. Absent: no Open page. */
  onOpenPage?: (bookId: string, page: number) => void;
  /** Whether that book can open here (it is still on their shelf). */
  canOpen?: (bookId: string) => boolean;
  /** Explain under a missed question. */
  explain?: boolean;
  /** Beside "What you missed" (today's prep: "4 saved to Mistakes"). */
  missedNote?: string;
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
            {missedNote ? <Text style={t.cnt}>{missedNote}</Text> : null}
          </View>
          <View style={t.list}>
            {missed.map((m) => (
              <MissCard key={m.n} m={m} onOpenPage={onOpenPage} canOpen={canOpen} explainable={explain} />
            ))}
          </View>
        </Rise>
      ) : null}
    </View>
  );
}

type Explaining =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; explained: MissExplained }
  | { status: 'error'; error: string };

function MissCard({
  m,
  onOpenPage,
  canOpen,
  explainable,
}: {
  m: ReviewItem & { n: number };
  onOpenPage?: (bookId: string, page: number) => void;
  canOpen?: (bookId: string) => boolean;
  explainable: boolean;
}) {
  const [ex, setEx] = useState<Explaining>({ status: 'idle' });
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    []
  );

  const pick = m.picked !== null ? m.choices[m.picked] : undefined;
  const answer = m.choices[m.correctIndex] ?? '';
  const slip = m.picked !== null ? (m.slips?.[m.picked] ?? '').trim() : '';
  const bookId = m.bookId ?? null;
  const page = m.page ?? null;
  const openable = !!(onOpenPage && bookId && page && (!canOpen || canOpen(bookId)));
  const explainButton = explainable && ex.status === 'idle';
  const both = openable && explainButton;

  async function run() {
    if (ex.status === 'loading') return;
    setEx({ status: 'loading' });
    const out = await explainMiss({
      prompt: m.prompt,
      choices: m.choices,
      right: answer,
      picked: pick ?? null,
      explanation: m.explanation,
      bookId,
      page,
    });
    if (!alive.current) return;
    setEx(out.explained ? { status: 'done', explained: out.explained } : { status: 'error', error: out.error ?? 'No answer came back. Try again.' });
  }

  return (
    <View style={[t.card, t.miss]}>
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
        <View style={[t.ans, { backgroundColor: look.mintPale }]} accessible accessibilityLabel={`Right answer: ${answer}`}>
          <View style={t.ansIcon}>
            <Glyph name="check" size={13} color={colors.mintText} strokeWidth={2.8} />
          </View>
          <Text style={[t.ansText, { color: colors.mintText }]}>{answer}</Text>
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

      {openable || explainButton ? (
        <View style={t.acts}>
          {openable ? (
            <PressScale
              onPress={() => onOpenPage!(bookId!, page!)}
              accessibilityRole="button"
              accessibilityLabel={`Open page ${page}`}
              containerStyle={both ? t.actHalf : t.actOne}
              style={t.act}
            >
              <Glyph name="book" size={16} color={colors.purple} strokeWidth={2.1} />
              <Text style={t.actText}>Open page</Text>
            </PressScale>
          ) : null}
          {explainButton ? (
            <PressScale
              onPress={() => void run()}
              accessibilityRole="button"
              accessibilityLabel={`Explain question ${m.n}`}
              containerStyle={both ? t.actHalf : t.actOne}
              style={t.act}
            >
              <Glyph name="sparkles" size={16} color={colors.purple} strokeWidth={1.9} />
              <Text style={t.actText}>Explain</Text>
            </PressScale>
          ) : null}
        </View>
      ) : null}

      {ex.status !== 'idle' ? (
        <View style={t.exp} accessibilityLiveRegion="polite">
          <View style={t.expHead}>
            <Glyph name="sparkles" size={15} color={look.navy} strokeWidth={1.9} />
            <Text style={t.expTitle}>{bookId && page ? `From p. ${page}` : 'Explained'}</Text>
          </View>
          {slip ? (
            <View style={t.slip}>
              <Text style={t.slipLabel}>Why your answer was tempting</Text>
              <Text style={t.slipText}>{slip}</Text>
            </View>
          ) : null}
          {ex.status === 'loading' ? (
            <View style={t.points} accessibilityLabel="Writing the explanation">
              {[0.92, 0.78, 0.86].map((w, i) => (
                <View key={i} style={[t.pt, i > 0 && t.ptGap]}>
                  <View style={[t.num, t.numIdle]} />
                  <View style={[t.bone, { width: `${w * 100}%` }]} />
                </View>
              ))}
            </View>
          ) : ex.status === 'done' ? (
            <Rise delay={0}>
              <View style={t.points}>
                {ex.explained.points.map((p, i) => (
                  <View key={i} style={[t.pt, i > 0 && t.ptGap]}>
                    <View style={t.num}>
                      <Text style={t.numText}>{i + 1}</Text>
                    </View>
                    <Text style={t.ptText}>{p}</Text>
                  </View>
                ))}
              </View>
              {ex.explained.story ? (
                <View style={t.story}>
                  <Text style={t.storyLabel}>As a story</Text>
                  <Text style={t.storyText}>{ex.explained.story}</Text>
                </View>
              ) : null}
              {ex.explained.trick ? (
                <View style={t.trick}>
                  <Text style={t.trickLabel}>Remember it</Text>
                  <Text style={t.trickText}>{ex.explained.trick}</Text>
                </View>
              ) : null}
            </Rise>
          ) : (
            <View style={t.failed}>
              <ErrorNote text={ex.error} />
              <PressScale onPress={() => void run()} accessibilityRole="button" containerStyle={t.retryBox} style={t.retry}>
                <Text style={t.retryText}>Try again</Text>
              </PressScale>
            </View>
          )}
        </View>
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
  // Open page · Explain: the pale purple partner buttons.
  acts: { flexDirection: 'row', gap: 8, marginTop: 2 },
  actHalf: { flex: 1 },
  actOne: { alignSelf: 'flex-start' },
  act: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: colors.purpleSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  actText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
  // The explanation, under a hairline in the same card.
  exp: { marginTop: 2, paddingTop: 14, borderTopWidth: 1, borderTopColor: look.hairline },
  expHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  expTitle: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: look.navy },
  slip: { marginTop: 12 },
  slipLabel: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: colors.redText },
  slipText: { marginTop: 3, fontFamily: font.regular, fontSize: 13.5, lineHeight: 20, color: SRC_INK },
  points: { marginTop: 14 },
  pt: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  ptGap: { marginTop: 10 },
  num: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -1,
  },
  numIdle: { backgroundColor: look.field },
  numText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.lavenderInk },
  ptText: { flex: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
  bone: { height: 12, borderRadius: 6, marginTop: 4, backgroundColor: look.field, flexShrink: 1 },
  // The same idea told for fun (11 Dec): plain text under its label, no box.
  story: { marginTop: 16 },
  storyLabel: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.navy },
  storyText: { marginTop: 4, fontFamily: font.regular, fontSize: 14, lineHeight: 21, color: colors.ink },
  trick: { marginTop: 14, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 14, backgroundColor: look.butter },
  trickLabel: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.butterInk },
  trickText: { marginTop: 3, fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  failed: { marginTop: 12, gap: 6 },
  retryBox: { alignSelf: 'flex-start' },
  retry: { height: 44, justifyContent: 'center', paddingHorizontal: 2 },
  retryText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
});
