import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { PressScale, Rise } from '../home/homeMotion';
import { Chip, CircleButton, ErrorNote, font, Glyph, PlayMark, scoreTone } from '../study/ui';
import { deleteRecordings, playRecording, readingTime, speak, vivaLanguage } from '../../lib/voice';
import { explainVivaMiss, isGood, VivaExplained, VivaQuestion, VivaTurn } from '../../state/viva';
import { formatMarks, MarkedAnswer, MarkedPoint } from '../../state/writtenQuiz';
import { colors, look } from '../../theme';
import { clockText, VivaRecording } from './VivaCall';
import { VGlyph } from './vivaGlyphs';

/**
 * After the call (board VivaReview, approved 8 Dec): QuizResult's sheet
 * holds a dot per answer (tap one for its full marking, VivaAnswer) and,
 * for each answer under 80%, what was missed, the student's own answer to
 * play back, the model answer read out, the book page and Explain. The book
 * page shows only here ([[no question text before a test]]).
 */

/** Board-only colours (TestReview's). */
const SRC_INK = '#4A4757';
const KP_INK = '#2A2836';
const PALE = '#F4F2F8';

/** One thing playing at a time: "2:you" (their answer) or "2:model". */
function usePlayer() {
  const [playing, setPlaying] = useState<string | null>(null);
  const stopper = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      stopper.current?.();
    },
    []
  );
  function toggle(key: string, start: (end: () => void) => () => void) {
    stopper.current?.();
    stopper.current = null;
    if (playing === key) {
      setPlaying(null);
      return;
    }
    setPlaying(key);
    stopper.current = start(() => {
      stopper.current = null;
      setPlaying((p) => (p === key ? null : p));
    });
  }
  return { playing, toggle };
}

type Player = ReturnType<typeof usePlayer>;

function Listens({ id, recording, modelAnswer, player }: { id: number; recording: VivaRecording | null; modelAnswer: string; player: Player }) {
  const model = modelAnswer.trim();
  if (!recording && !model) return null;
  return (
    <View style={r.listens}>
      {recording ? (
        <Listen
          label="Your answer"
          time={recording.ms ? clockText(Math.max(1, Math.round(recording.ms / 1000))) : null}
          on={player.playing === `${id}:you`}
          first
          onPress={() => player.toggle(`${id}:you`, (end) => playRecording(recording.uri, end).stop)}
        />
      ) : null}
      {model ? (
        <Listen
          label="Model answer"
          time={clockText(Math.max(1, Math.round(readingTime(model) / 1000)))}
          on={player.playing === `${id}:model`}
          first={!recording}
          onPress={() => player.toggle(`${id}:model`, (end) => speak(model, { lang: vivaLanguage(model), onDone: end }).stop)}
        />
      ) : null}
    </View>
  );
}

/** One recording to play: your own answer from the call, or the model answer read out. */
function Listen({ label, time, on, first, onPress }: { label: string; time: string | null; on: boolean; first?: boolean; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${on ? 'Stop' : 'Play'} ${label}${time ? `, ${time}` : ''}`}
      to={0.98}
      style={[r.listen, !first && r.listenRule]}
    >
      <View style={[r.playDot, on && r.playDotOn]}>
        {on ? <VGlyph name="pause" size={14} color="#FFFFFF" strokeWidth={2.8} /> : <PlayMark size={11} color="#FFFFFF" />}
      </View>
      <Text style={r.listenText}>{label}</Text>
      {time ? <Text style={r.listenTime}>{time}</Text> : null}
    </PressScale>
  );
}

function PointLines({ points }: { points: MarkedPoint[] }) {
  return (
    <View style={r.lines}>
      {points.map((x, i) => {
        const full = x.got >= x.marks;
        const none = x.got <= 0;
        const bg = full ? look.mintPale : none ? colors.redSoft : colors.yellowSoft;
        const ink = full ? colors.mintText : none ? colors.redText : colors.yellowText;
        return (
          <View
            key={i}
            style={[r.line, { backgroundColor: bg }]}
            accessible
            accessibilityLabel={`${x.point}. ${full ? 'Got it' : none ? 'Missed' : 'Half'}${x.note ? `. ${x.note}` : ''}`}
          >
            <View style={r.lineIcon}>
              {full ? (
                <Glyph name="check" size={13} color={colors.mintText} strokeWidth={2.8} />
              ) : none ? (
                <Glyph name="close" size={13} color={colors.redText} strokeWidth={2.8} />
              ) : (
                <Text style={r.lineHalf}>½</Text>
              )}
            </View>
            <View style={r.flexText}>
              <Text style={[r.lineText, { color: ink }]}>{x.point}</Text>
              {x.note ? <Text style={r.lineNote}>{x.note}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* The sheet under the result                                          */
/* ------------------------------------------------------------------ */

export function VivaReview({
  questions,
  marks,
  recordings,
  onOpenAnswer,
  onOpenPage,
}: {
  questions: VivaQuestion[];
  marks: (MarkedAnswer | null)[];
  recordings: (VivaRecording | null)[];
  onOpenAnswer: (i: number) => void;
  onOpenPage?: (bookId: string, page: number) => void;
}) {
  const player = usePlayer();
  const good = marks.filter(isGood).length;
  const missed = questions.map((q, i) => ({ q, i, m: marks[i] })).filter((x) => x.m && !isGood(x.m));

  return (
    <View>
      <Rise delay={170}>
        <View style={r.lab}>
          <Text style={r.h2} accessibilityRole="header">
            Your answers
          </Text>
          <Text style={r.cnt}>
            {good} of {questions.length} good
          </Text>
        </View>
        <View style={[r.card, r.strip, questions.length === 1 && r.stripOne]}>
          {questions.map((_, i) => {
            const m = marks[i];
            const share = m && m.outOf > 0 ? m.total / m.outOf : 0;
            const ok = isGood(m);
            const half = !ok && share >= 0.5;
            return (
              <PressScale
                key={i}
                onPress={() => onOpenAnswer(i)}
                accessibilityRole="button"
                accessibilityLabel={`Question ${i + 1}, ${formatMarks(m?.total ?? 0)} of ${m?.outOf ?? 0}`}
                to={0.94}
                style={r.dotCol}
              >
                <View style={[r.dot, { backgroundColor: ok ? look.mintPale : half ? colors.yellowSoft : colors.redSoft }]}>
                  {ok ? (
                    <Glyph name="check" size={19} color={colors.mintText} strokeWidth={2.6} />
                  ) : half ? (
                    <Text style={r.dotHalf}>½</Text>
                  ) : (
                    <Glyph name="close" size={19} color={colors.redText} strokeWidth={2.6} />
                  )}
                </View>
                <Text style={r.dotNo}>{i + 1}</Text>
              </PressScale>
            );
          })}
        </View>
      </Rise>

      {missed.length > 0 ? (
        <Rise delay={220}>
          <View style={[r.lab, r.labGap]}>
            <Text style={r.h2} accessibilityRole="header">
              What you missed
            </Text>
          </View>
          <View style={r.cards}>
            {missed.map(({ q, i, m }) => (
              <MissCard key={i} n={i + 1} q={q} m={m!} recording={recordings[i] ?? null} player={player} onOpenPage={onOpenPage} />
            ))}
          </View>
        </Rise>
      ) : null}
    </View>
  );
}

type Explaining = { status: 'idle' } | { status: 'loading' } | { status: 'done'; explained: VivaExplained } | { status: 'error'; error: string };

function MissCard({
  n,
  q,
  m,
  recording,
  player,
  onOpenPage,
}: {
  n: number;
  q: VivaQuestion;
  m: MarkedAnswer;
  recording: VivaRecording | null;
  player: Player;
  onOpenPage?: (bookId: string, page: number) => void;
}) {
  const [ex, setEx] = useState<Explaining>({ status: 'idle' });
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    []
  );
  const lost = m.points.filter((x) => x.got < x.marks);
  const bookId = q.source?.bookId ?? null;
  const page = q.source?.page ?? null;
  const label = q.source?.label ?? null;
  const openable = !!(onOpenPage && bookId && page);
  const explainButton = ex.status === 'idle';
  const both = openable && explainButton;

  async function run() {
    if (ex.status === 'loading') return;
    setEx({ status: 'loading' });
    const out = await explainVivaMiss({ prompt: q.prompt, missed: lost.map((x) => x.point), bookId, page });
    if (!alive.current) return;
    setEx(out.explained ? { status: 'done', explained: out.explained } : { status: 'error', error: out.error ?? 'No answer came back. Try again.' });
  }

  return (
    <View style={[r.card, r.miss]}>
      <View style={r.qTag}>
        <Text style={r.qTagText}>Question {n}</Text>
      </View>
      <Text style={r.prompt}>{q.prompt}</Text>
      <PointLines points={lost} />
      <Listens id={n} recording={recording} modelAnswer={q.modelAnswer} player={player} />
      {label ? (
        <View style={r.src}>
          <Glyph name="book" size={14} color={SRC_INK} strokeWidth={2} />
          <Text style={r.srcText} numberOfLines={1}>
            {label}
          </Text>
        </View>
      ) : null}

      {openable || explainButton ? (
        <View style={r.acts}>
          {openable ? (
            <PressScale
              onPress={() => onOpenPage!(bookId!, page!)}
              accessibilityRole="button"
              accessibilityLabel={`Open page ${page}`}
              containerStyle={both ? r.actHalf : r.actOne}
              style={r.act}
            >
              <Glyph name="book" size={16} color={colors.purple} strokeWidth={2.1} />
              <Text style={r.actText}>Open page</Text>
            </PressScale>
          ) : null}
          {explainButton ? (
            <PressScale
              onPress={() => void run()}
              accessibilityRole="button"
              accessibilityLabel={`Explain question ${n}`}
              containerStyle={both ? r.actHalf : r.actOne}
              style={r.act}
            >
              <Glyph name="sparkles" size={16} color={colors.purple} strokeWidth={1.9} />
              <Text style={r.actText}>Explain</Text>
            </PressScale>
          ) : null}
        </View>
      ) : null}

      {ex.status !== 'idle' ? (
        <View style={r.exp} accessibilityLiveRegion="polite">
          <View style={r.expHead}>
            <Glyph name="sparkles" size={15} color={look.navy} strokeWidth={1.9} />
            <Text style={r.expTitle}>{bookId && page ? `From p. ${page}` : 'Explained'}</Text>
          </View>
          {ex.status === 'loading' ? (
            <View style={r.points} accessibilityLabel="Writing the explanation">
              {[0.92, 0.78, 0.86].map((w, i) => (
                <View key={i} style={[r.pt, i > 0 && r.ptGap]}>
                  <View style={[r.num, r.numIdle]} />
                  <View style={[r.bone, { width: `${w * 100}%` }]} />
                </View>
              ))}
            </View>
          ) : ex.status === 'done' ? (
            <Rise delay={0}>
              <View style={r.points}>
                {ex.explained.points.map((p, i) => (
                  <View key={i} style={[r.pt, i > 0 && r.ptGap]}>
                    <View style={r.num}>
                      <Text style={r.numText}>{i + 1}</Text>
                    </View>
                    <Text style={r.ptText}>{p}</Text>
                  </View>
                ))}
              </View>
              {ex.explained.trick ? (
                <View style={r.trick}>
                  <Text style={r.trickLabel}>Remember it</Text>
                  <Text style={r.trickText}>{ex.explained.trick}</Text>
                </View>
              ) : null}
            </Rise>
          ) : (
            <View style={r.failed}>
              <ErrorNote text={ex.error} />
              <PressScale onPress={() => void run()} accessibilityRole="button" containerStyle={r.retryBox} style={r.retry}>
                <Text style={r.retryText}>Try again</Text>
              </PressScale>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* One answer in full (a dot tapped)                                    */
/* ------------------------------------------------------------------ */

export function VivaAnswer({
  topInset,
  bottomInset,
  n,
  q,
  m,
  turn,
  recording,
  onBack,
}: {
  topInset: number;
  bottomInset: number;
  n: number;
  q: VivaQuestion;
  m: MarkedAnswer | null;
  turn: VivaTurn | null;
  recording: VivaRecording | null;
  onBack: () => void;
}) {
  const player = usePlayer();
  const tone = scoreTone(m?.total ?? 0, m?.outOf ?? q.marks);
  const said = turn?.said.trim() ?? '';
  const follow = turn?.followUp.trim() ?? '';
  const saidFollow = turn?.saidFollow.trim() ?? '';
  return (
    <View style={a.page}>
      <StatusBar style="dark" />
      <View style={[a.topb, { paddingTop: topInset + 8 }]}>
        <CircleButton onPress={onBack} label="Back" glyph="back" />
        <Text style={a.topTitle}>Question {n}</Text>
        <View style={a.topSpace} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: bottomInset + 40 }} showsVerticalScrollIndicator={false}>
        <Rise>
          <View style={a.scoreRow}>
            <View style={a.scoreNums} accessible accessibilityLabel={`${formatMarks(m?.total ?? 0)} out of ${m?.outOf ?? q.marks} marks`}>
              <Text style={a.score}>{formatMarks(m?.total ?? 0)}</Text>
              <Text style={a.of}>/ {m?.outOf ?? q.marks}</Text>
            </View>
            <Chip label={tone.word} bg={tone.bg} fg={tone.fg} height={30} />
          </View>
          <Text style={a.prompt}>{q.prompt}</Text>
        </Rise>

        {m ? (
          <Rise delay={60}>
            <View style={a.gap}>
              <PointLines points={m.points} />
            </View>
            {m.feedback ? <Text style={a.feedback}>{m.feedback}</Text> : null}
          </Rise>
        ) : null}

        <Rise delay={100}>
          <Text style={a.lab}>What you said</Text>
          <View style={a.said}>
            <Text style={[a.saidText, !said && a.saidNone]}>{said || 'Nothing heard'}</Text>
            {follow ? (
              <>
                <View style={a.followHead}>
                  <VGlyph name="follow" size={14} color={look.navy} strokeWidth={2.2} />
                  <Text style={a.followQ}>{follow}</Text>
                </View>
                <Text style={[a.saidText, !saidFollow && a.saidNone]}>{saidFollow || 'Nothing heard'}</Text>
              </>
            ) : null}
          </View>
          <View style={a.gap}>
            <Listens id={n} recording={recording} modelAnswer={q.modelAnswer} player={player} />
          </View>
        </Rise>
      </ScrollView>
    </View>
  );
}

/** The recordings are the student's voice: they go when the result closes. */
export function dropRecordings(list: (VivaRecording | null)[]) {
  deleteRecordings(list.filter((x): x is VivaRecording => !!x).map((x) => x.uri));
}

/* ------------------------------------------------------------------ */
/* Styles: TestReview's, and WrittenPlayer's marked answer              */
/* ------------------------------------------------------------------ */

const r = StyleSheet.create({
  flexText: { flex: 1, minWidth: 0, gap: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  lab: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginHorizontal: 2, marginBottom: 10 },
  labGap: { marginTop: 20 },
  h2: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  cnt: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  strip: { paddingVertical: 14, paddingHorizontal: 40, flexDirection: 'row', justifyContent: 'space-between' },
  stripOne: { justifyContent: 'center' },
  dotCol: { alignItems: 'center', gap: 6 },
  dot: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  dotHalf: { fontFamily: font.medium, fontSize: 18, lineHeight: 22, color: colors.yellowText },
  dotNo: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  cards: { gap: 12 },
  miss: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  qTag: { alignSelf: 'flex-start', height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: look.field, justifyContent: 'center' },
  qTagText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: SRC_INK },
  prompt: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, color: KP_INK },
  lines: { gap: 8 },
  line: { minHeight: 44, paddingVertical: 10, paddingLeft: 10, paddingRight: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  lineIcon: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  lineHalf: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: colors.yellowText },
  lineText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  lineNote: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: SRC_INK },
  listens: { borderRadius: 16, backgroundColor: PALE, overflow: 'hidden' },
  listen: { minHeight: 52, paddingLeft: 10, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  listenRule: { borderTopWidth: 1, borderTopColor: '#FFFFFF' },
  playDot: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
  playDotOn: { paddingLeft: 0 },
  listenText: { flex: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.ink },
  listenTime: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  src: {
    alignSelf: 'flex-start',
    height: 30,
    paddingLeft: 9,
    paddingRight: 11,
    borderRadius: 15,
    backgroundColor: PALE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  srcText: { flexShrink: 1, fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: SRC_INK },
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
  exp: { marginTop: 2, paddingTop: 14, borderTopWidth: 1, borderTopColor: look.hairline },
  expHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  expTitle: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: look.navy },
  points: { marginTop: 14 },
  pt: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  ptGap: { marginTop: 10 },
  num: { width: 22, height: 22, borderRadius: 11, backgroundColor: look.lavender, alignItems: 'center', justifyContent: 'center', marginTop: -1 },
  numIdle: { backgroundColor: look.field },
  numText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.lavenderInk },
  ptText: { flex: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
  bone: { height: 12, borderRadius: 6, marginTop: 4, backgroundColor: look.field, flexShrink: 1 },
  trick: { marginTop: 14, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 14, backgroundColor: look.butter },
  trickLabel: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.butterInk },
  trickText: { marginTop: 3, fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  failed: { marginTop: 12, gap: 6 },
  retryBox: { alignSelf: 'flex-start' },
  retry: { height: 44, justifyContent: 'center', paddingHorizontal: 2 },
  retryText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
});

const a = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  topb: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  topTitle: { flex: 1, textAlign: 'center', fontFamily: font.semiBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  topSpace: { width: 44 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  scoreNums: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  score: { fontFamily: font.display, fontSize: 40, lineHeight: 44, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
  of: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.muted, fontVariant: ['tabular-nums'] },
  prompt: { marginTop: 12, fontFamily: font.medium, fontSize: 16, lineHeight: 23, color: KP_INK },
  gap: { marginTop: 16 },
  feedback: { marginTop: 14, fontFamily: font.regular, fontSize: 14, lineHeight: 21, color: SRC_INK },
  lab: { marginTop: 22, marginBottom: 10, marginHorizontal: 2, fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.muted },
  said: { borderRadius: 18, backgroundColor: '#FFFFFF', padding: 16, gap: 10, boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)' },
  saidText: { fontFamily: font.regular, fontSize: 15, lineHeight: 23, color: colors.ink },
  saidNone: { color: colors.muted },
  followHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: look.hairline },
  followQ: { flex: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: look.navy },
});
