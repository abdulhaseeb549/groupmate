import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Chapter } from '../../utils/pdfReader/reader';
import { colors, look } from '../../theme';
import { card, font, Glyph, Label } from './ui';

export type PageRange = { from: number; to: number };

type Props = {
  pageCount: number;
  chapters: Chapter[];
  range: PageRange | null;
  onChange: (range: PageRange | null) => void;
  /** Most pages one quiz can cover (fewer for scanned books). */
  limit: number;
  scanned: boolean;
};

const CHAPTERS_SHOWN = 8;

/** Whether a range can be quizzed on: in the book, in order, and not too long. */
export function rangeProblem(range: PageRange | null, pageCount: number, limit: number): string | null {
  if (!range) return 'Pick the pages to cover.';
  if (range.from < 1 || range.to > pageCount || range.from > range.to) return `Pages go from 1 to ${pageCount}.`;
  const n = range.to - range.from + 1;
  if (n > limit) return `That's ${n} pages. Pick up to ${limit} for one quiz.`;
  return null;
}

/**
 * Which part of a big PDF the quiz covers: the book's own chapters when it
 * has them (tap one, or tap a second to take in everything between), and
 * From/To page boxes either way. New look: grey fields, a white card list,
 * navy ticks.
 */
export function PagePicker({ pageCount, chapters, range, onChange, limit, scanned }: Props) {
  const spans = useMemo(
    () =>
      chapters.map((c, i) => ({
        ...c,
        end: Math.max(c.page, (chapters[i + 1]?.page ?? pageCount + 1) - 1),
      })),
    [chapters, pageCount]
  );
  const [showAll, setShowAll] = useState(false);
  const [fromText, setFromText] = useState(range ? String(range.from) : '');
  const [toText, setToText] = useState(range ? String(range.to) : '');

  // Keep the boxes in step when a chapter tap changes the range.
  useEffect(() => {
    setFromText(range ? String(range.from) : '');
    setToText(range ? String(range.to) : '');
  }, [range?.from, range?.to]);

  // The chapters the current range covers exactly, if it lines up with them.
  const startIdx = range ? spans.findIndex((s) => s.page === range.from) : -1;
  const endIdx = range ? spans.findIndex((s) => s.end === range.to) : -1;
  const picked = startIdx >= 0 && endIdx >= startIdx ? [startIdx, endIdx] : null;

  function tapChapter(i: number) {
    let next: [number, number] | null;
    if (!picked) next = [i, i];
    else if (i < picked[0] || i > picked[1]) next = [Math.min(picked[0], i), Math.max(picked[1], i)];
    else if (picked[0] !== picked[1]) next = [i, i];
    else next = null;
    onChange(next ? { from: spans[next[0]].page, to: spans[next[1]].end } : null);
  }

  function typed(fromValue: string, toValue: string) {
    setFromText(fromValue);
    setToText(toValue);
    const from = Number(fromValue);
    const to = Number(toValue);
    if (fromValue && toValue && Number.isInteger(from) && Number.isInteger(to)) onChange({ from, to });
    else onChange(null);
  }

  const problem = range ? rangeProblem(range, pageCount, limit) : null;
  const count = range && !problem ? range.to - range.from + 1 : 0;
  const shown = showAll ? spans : spans.slice(0, CHAPTERS_SHOWN);

  return (
    <View>
      <Label>Pages</Label>

      <View style={styles.fields}>
        <PageField label="From" value={fromText} onChange={(v) => typed(v, toText)} bad={!!problem} />
        <Text style={styles.dash}>–</Text>
        <PageField label="To" value={toText} onChange={(v) => typed(fromText, v)} bad={!!problem} />
      </View>
      <Text style={[styles.m, styles.note, problem ? styles.bad : null]} accessibilityLiveRegion="polite">
        {problem ??
          (count > 0
            ? `${count} ${count === 1 ? 'page' : 'pages'} of ${pageCount}`
            : `Up to ${limit} pages${scanned ? ' (scanned book)' : ''} of ${pageCount}`)}
      </Text>

      {spans.length >= 2 ? (
        <View style={styles.list}>
          {shown.map((s, i) => {
            const on = !!picked && i >= picked[0] && i <= picked[1];
            return (
              <Pressable
                key={`${s.page}-${i}`}
                onPress={() => tapChapter(i)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${s.title}, pages ${s.page} to ${s.end}`}
                style={({ pressed }) => [styles.row, i > 0 && styles.rule, pressed && styles.pressed]}
              >
                <View style={[styles.tick, on ? styles.tickOn : null]}>
                  {on ? <Glyph name="check" size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
                <Text style={[styles.t, styles.flex]} numberOfLines={2}>
                  {s.title}
                </Text>
                <Text style={styles.m}>{s.page === s.end ? `p. ${s.page}` : `p. ${s.page}–${s.end}`}</Text>
              </Pressable>
            );
          })}
          {spans.length > CHAPTERS_SHOWN ? (
            <Pressable
              onPress={() => setShowAll((v) => !v)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.more, styles.rule, pressed && styles.pressed]}
            >
              <Text style={styles.moreText}>{showAll ? 'Show fewer' : `Show all ${spans.length} chapters`}</Text>
              <View style={{ transform: [{ rotate: showAll ? '-90deg' : '90deg' }] }}>
                <Glyph name="chevronRight" size={16} color={colors.purple} strokeWidth={2.2} />
              </View>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function PageField({ label, value, onChange, bad }: { label: string; value: string; onChange: (v: string) => void; bad: boolean }) {
  return (
    <View style={[styles.field, bad && styles.fieldBad]}>
      <Text style={styles.fieldLab}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(v.replace(/[^0-9]/g, '').slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        placeholder="–"
        placeholderTextColor={look.soft}
        accessibilityLabel={`${label} page`}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dash: {
    fontFamily: font.medium,
    fontSize: 16,
    color: look.soft,
  },
  field: {
    flex: 1,
    height: 60,
    borderRadius: 20,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  fieldBad: {
    boxShadow: `inset 0 0 0 1.5px ${colors.red}`,
  },
  fieldLab: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  input: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
    padding: 0,
  },
  note: {
    marginTop: 8,
    marginHorizontal: 2,
  },
  list: {
    ...card,
    marginTop: 12,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: look.hairline,
  },
  pressed: {
    backgroundColor: '#F7F5FB',
  },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#D9D6E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: {
    backgroundColor: look.navy,
    borderColor: look.navy,
  },
  t: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  m: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  bad: {
    color: colors.redText,
  },
  flex: {
    flex: 1,
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 52,
    paddingHorizontal: 16,
  },
  moreText: {
    fontFamily: font.semiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.purple,
  },
});
