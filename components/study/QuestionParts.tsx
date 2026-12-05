import { StyleSheet, Text, View } from 'react-native';
import { ExtractedQuestion, QuestionLevel } from '../../state/studyQuiz';
import { colors, look } from '../../theme';
import { card, font, Glyph, Sparkle } from './ui';

/**
 * The parts board BQuestion adds to a question: the level chip, the source
 * page chip, the statements / lists / passage of the advanced kinds, and the
 * "Your slip" card after a wrong answer. Older questions have none of these,
 * so the quiz player looks exactly as before for them.
 */

const LEVEL: Record<QuestionLevel, { label: string; bars: number }> = {
  remember: { label: 'Remember', bars: 1 },
  understand: { label: 'Understand', bars: 2 },
  apply: { label: 'Apply', bars: 3 },
};

/** Navy chip with three small bars: how deep the question goes. */
export function LevelChip({ level }: { level: QuestionLevel }) {
  const l = LEVEL[level];
  if (!l) return null;
  return (
    <View style={[s.chip, { backgroundColor: look.navy }]} accessible accessibilityLabel={`Level: ${l.label}`}>
      <View style={s.bars}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[s.bar, { backgroundColor: i < l.bars ? look.sun : 'rgba(255,255,255,0.3)' }]} />
        ))}
      </View>
      <Text style={[s.chipText, { color: '#FFFFFF' }]}>{l.label}</Text>
    </View>
  );
}

/** "Maths · p. 214" with a book; the student's notebook shows in butter. */
export function SourceChip({ label }: { label: string }) {
  const notebook = /notebook/i.test(label);
  const fg = notebook ? look.butterInk : look.lavenderInk;
  return (
    <View
      style={[s.chip, { backgroundColor: notebook ? look.butter : look.lavender }]}
      accessible
      accessibilityLabel={`From ${label}`}
    >
      <Glyph name="book" size={13} color={fg} strokeWidth={2} />
      <Text style={[s.chipText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** The chips row above a question, or null when the question has neither. */
export function QuestionChips({ question }: { question: ExtractedQuestion }) {
  if (!question.level && !question.sourceLabel) return null;
  return (
    <View style={s.chips}>
      {question.level ? <LevelChip level={question.level} /> : null}
      {question.sourceLabel ? <SourceChip label={question.sourceLabel} /> : null}
    </View>
  );
}

/**
 * The line to ask: the advanced kinds carry their statements, lists or
 * passage inside the prompt as well (so old screens can show them); here
 * they are drawn on their own and only the last line is asked.
 */
export function questionStem(q: ExtractedQuestion): string {
  if (!hasDetailBlock(q)) return q.prompt;
  const parts = q.prompt.split('\n\n');
  return parts[parts.length - 1].trim() || q.prompt;
}

export function hasDetailBlock(q: ExtractedQuestion): boolean {
  const d = q.detail;
  if (!d) return false;
  if ((q.kind === 'statements' || q.kind === 'assertion_reason') && d.statements?.length === 2) return true;
  if (q.kind === 'match' && d.columns?.left?.length && d.columns?.right?.length) return true;
  if (q.kind === 'case' && !!d.passage) return true;
  return false;
}

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi'];

/** Statements I/II, Assertion/Reason, List I/List II, or the case passage. */
export function QuestionDetailBlock({ question }: { question: ExtractedQuestion }) {
  const d = question.detail;
  if (!d || !hasDetailBlock(question)) return null;

  if (question.kind === 'statements' || question.kind === 'assertion_reason') {
    const tags = question.kind === 'assertion_reason' ? ['A', 'R'] : ['I', 'II'];
    return (
      <View style={[card, s.block]}>
        {(d.statements ?? []).map((text, i) => (
          <View key={i} style={s.stRow}>
            <View style={s.tag}>
              <Text style={s.tagText}>{tags[i]}</Text>
            </View>
            <Text style={s.stText}>{text}</Text>
          </View>
        ))}
      </View>
    );
  }

  if (question.kind === 'match' && d.columns) {
    return (
      <View style={[card, s.block]}>
        <Text style={s.listHead}>List I</Text>
        {d.columns.left.map((text, i) => (
          <View key={`l${i}`} style={s.listRow}>
            <Text style={s.listKey}>{'abcdef'[i]}</Text>
            <Text style={s.listText}>{text}</Text>
          </View>
        ))}
        <View style={s.hair} />
        <Text style={s.listHead}>List II</Text>
        {d.columns.right.map((text, i) => (
          <View key={`r${i}`} style={s.listRow}>
            <Text style={s.listKey}>{ROMAN[i]}</Text>
            <Text style={s.listText}>{text}</Text>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={[card, s.block]}>
      <Text style={s.passage}>{d.passage}</Text>
    </View>
  );
}

/** Numerical questions: the unit after each number, unless the option has it already. */
export function choiceLabel(q: ExtractedQuestion, choice: string): string {
  const unit = q.kind === 'numerical' ? q.detail?.unit : undefined;
  if (!unit || choice.trim().endsWith(unit)) return choice;
  return `${choice} ${unit}`;
}

/** Why the chosen wrong option was tempting: from record_answer, else the question's own slips. */
export function slipFor(q: ExtractedQuestion, chosen: number | null, fromServer?: string | null): string | null {
  if (chosen === null || chosen === q.correctIndex) return null;
  const s = (fromServer ?? q.detail?.slips?.[chosen] ?? '').trim();
  return s || null;
}

/** BQuestion's white card: a navy star tile, "Your slip: …", and the explanation. */
export function SlipCard({ slip, explanation }: { slip: string; explanation: string }) {
  return (
    <View style={[card, s.slip]} role="status">
      <View style={s.slipHead}>
        <View style={s.slipMark}>
          <Sparkle size={14} color={look.sun} />
        </View>
        <Text style={s.slipTitle}>Your slip: {slip}</Text>
      </View>
      {explanation ? <Text style={s.slipBody}>{explanation}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  bars: {
    flexDirection: 'row',
    gap: 2,
  },
  bar: {
    width: 4,
    height: 10,
    borderRadius: 2,
  },
  block: {
    borderRadius: 22,
    padding: 14,
    gap: 10,
  },
  stRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  tag: {
    minWidth: 26,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: look.lavenderInk,
  },
  stText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: '#3B3946',
  },
  listHead: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  listRow: {
    flexDirection: 'row',
    gap: 10,
  },
  listKey: {
    width: 22,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: look.lavenderInk,
  },
  listText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: '#3B3946',
  },
  hair: {
    height: 0.5,
    backgroundColor: look.hairline,
    marginVertical: 2,
  },
  passage: {
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: '#3B3946',
  },
  slip: {
    borderRadius: 22,
    padding: 14,
  },
  slipHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  slipMark: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slipTitle: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  slipBody: {
    marginTop: 8,
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: '#3B3946',
  },
});
