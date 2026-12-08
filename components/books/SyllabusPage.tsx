import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { PressScale, Rise } from '../home/homeMotion';
import { Book } from '../../state/books';
import { useRecordScreen } from '../../state/appEvents';
import { OutlineSubject, OutlineTopic, OutlineUnit, unitDone } from '../../state/syllabus';
import { colors, look } from '../../theme';
import { BottomBar, card, CircleButton, ErrorNote, font, Glyph, Label, PrimaryButton, Spinner } from '../study/ui';
import { art, DoneTick, Ring, RowLine, toneFor } from './bookArt';
import { StatusScrim } from '../StatusScrim';

/**
 * The Syllabus page (8 Dec, his pick "Open a real syllabus page"): the
 * syllabus card on Books and the Syllabus tiles open this instead of "What
 * you learned today". Every subject, its units with a tick on the done ones,
 * and a unit's topics when it is opened; a topic a book covers opens the
 * book at that page. "What I learned today" is the one button at the bottom.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  /** null while loading. */
  outline: OutlineSubject[] | null;
  error: string | null;
  books: Book[];
  /** Subject ids in syllabus order, so a subject keeps its colour everywhere. */
  subjectOrder: string[];
  onBack: () => void;
  onChange: () => void;
  onLearned: () => void;
  onOpenPage: (bookId: string, page: number) => void;
  onSetDone: (unitId: string, done: boolean) => void;
};

export function SyllabusPage({
  topInset,
  bottomInset,
  outline,
  error,
  books,
  subjectOrder,
  onBack,
  onChange,
  onLearned,
  onOpenPage,
  onSetDone,
}: Props) {
  useRecordScreen('syllabus:page');

  const totals = useMemo(() => {
    let units = 0;
    let unitsDone = 0;
    let topics = 0;
    let learned = 0;
    for (const sub of outline ?? []) {
      for (const u of sub.units) {
        units += 1;
        if (unitDone(u)) unitsDone += 1;
        topics += u.topics.length;
        learned += u.topics.filter((t) => t.learnedOn !== null).length;
      }
    }
    // The same % as the Syllabus tiles on Home and Study: topics learned.
    const pct = topics > 0 ? Math.round((learned / topics) * 100) : units > 0 ? Math.round((unitsDone / units) * 100) : 0;
    return { units, unitsDone, topics, learned, pct };
  }, [outline]);

  // The unit being studied now starts open: the first one begun but not done, else the first not done.
  const [open, setOpen] = useState<string | null>(() => firstOpen(outline));
  const [opened, setOpened] = useState(outline !== null);
  if (!opened && outline !== null) {
    setOpened(true);
    setOpen(firstOpen(outline));
  }

  const bookTitle = (id: string | null) => (id ? books.find((b) => b.id === id)?.title ?? null : null);

  return (
    <View style={s.flex}>
      <ScrollView
        style={s.flex}
        contentContainerStyle={{ paddingTop: topInset + 20, paddingBottom: bottomInset + 120, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={art.topb}>
          <CircleButton onPress={onBack} label="Back" glyph="back" />
          <PressScale onPress={onChange} accessibilityRole="button" style={s.change} hitSlop={6}>
            <Text style={s.changeText}>Change</Text>
          </PressScale>
        </View>
        <Text style={[art.title, { marginTop: 12 }]} accessibilityRole="header">
          Syllabus
        </Text>

        {error ? <ErrorNote text={error} style={{ marginTop: 16 }} /> : null}

        {outline === null ? (
          <View style={s.loading}>
            <Spinner light={false} />
          </View>
        ) : (
          <>
            <Rise delay={30}>
              <View style={s.hero} accessibilityLabel={`${totals.unitsDone} of ${totals.units} units done, ${totals.pct} percent`}>
                <View style={s.heroRings} pointerEvents="none">
                  <Svg width={170} height={170} viewBox="0 0 170 170">
                    <Circle cx={85} cy={85} r={83} fill="#fff" opacity={0.08} />
                    <Circle cx={85} cy={85} r={50} fill="#fff" opacity={0.07} />
                  </Svg>
                </View>
                <Ring progress={totals.pct / 100}>
                  <Text style={s.ringText}>{totals.pct}%</Text>
                </Ring>
                <View style={s.heroText}>
                  <Text style={s.heroBig}>
                    {totals.unitsDone} of {totals.units} {totals.units === 1 ? 'unit' : 'units'} done
                  </Text>
                  {totals.topics > 0 ? (
                    <Text style={s.heroSub}>
                      {totals.learned} of {totals.topics} topics learned
                    </Text>
                  ) : null}
                </View>
              </View>
            </Rise>

            {outline.map((sub, si) => {
              const tone = toneFor(sub.id, subjectOrder);
              const done = sub.units.filter(unitDone).length;
              return (
                <Rise key={sub.id} delay={60 + si * 40}>
                  <Label
                    right={
                      <Text style={s.labRight}>
                        {done} of {sub.units.length} done
                      </Text>
                    }
                  >
                    {sub.name}
                  </Label>
                  <View style={[card, s.units]}>
                    {sub.units.map((u, i) => (
                      <UnitRow
                        key={u.id}
                        unit={u}
                        first={i === 0}
                        ink={tone.ink}
                        chipBg={tone.bg}
                        open={open === u.id}
                        onToggle={() => setOpen((o) => (o === u.id ? null : u.id))}
                        bookTitle={bookTitle}
                        onOpenPage={onOpenPage}
                        onSetDone={onSetDone}
                      />
                    ))}
                  </View>
                </Rise>
              );
            })}
          </>
        )}
      </ScrollView>

      <BottomBar bottomInset={bottomInset}>
        <PrimaryButton
          label="What I learned today"
          onPress={onLearned}
          trailing={<Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} />}
          style={s.flex}
        />
      </BottomBar>
      <StatusScrim />
    </View>
  );
}

function firstOpen(outline: OutlineSubject[] | null): string | null {
  const units = (outline ?? []).flatMap((x) => x.units);
  const begun = units.find((u) => !unitDone(u) && u.topics.some((t) => t.learnedOn !== null));
  return (begun ?? units.find((u) => !unitDone(u)) ?? null)?.id ?? null;
}

function UnitRow({
  unit,
  first,
  ink,
  chipBg,
  open,
  onToggle,
  bookTitle,
  onOpenPage,
  onSetDone,
}: {
  unit: OutlineUnit;
  first: boolean;
  ink: string;
  chipBg: string;
  open: boolean;
  onToggle: () => void;
  bookTitle: (id: string | null) => string | null;
  onOpenPage: (bookId: string, page: number) => void;
  onSetDone: (unitId: string, done: boolean) => void;
}) {
  const done = unitDone(unit);
  const learned = unit.topics.filter((t) => t.learnedOn !== null).length;
  const total = unit.topics.length;
  // A unit every topic of which is learned is done by itself; only a hand tick can be taken back.
  const byHand = unit.doneAt !== null && !(total > 0 && learned === total);

  return (
    <View>
      <PressScale
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${unit.title}, ${done ? 'done' : total > 0 ? `${learned} of ${total} topics` : 'not done'}`}
        to={0.98}
      >
        <View style={[art.row, s.unitRow]}>
          {first ? null : <RowLine left={56} />}
          <View style={s.unitMark}>
            {done ? (
              <DoneTick size={28} />
            ) : (
              <Ring size={28} stroke={3.5} progress={total > 0 ? learned / total : 0} track="#E9E6F0" fill={ink} />
            )}
          </View>
          <View style={s.unitText}>
            <Text style={[art.rowTitle, done && s.doneTitle]} numberOfLines={open ? undefined : 2}>
              {unit.title}
            </Text>
            {total > 0 ? (
              <Text style={art.sub}>
                {learned} of {total} topics
              </Text>
            ) : null}
          </View>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Glyph name="chevronRight" size={16} color="#ABA7B6" strokeWidth={2.2} />
          </View>
        </View>
      </PressScale>

      {open ? (
        <View style={s.topics}>
          {unit.topics.map((t) => (
            <TopicRow key={t.id} topic={t} ink={ink} chipBg={chipBg} bookTitle={bookTitle} onOpenPage={onOpenPage} />
          ))}
          {done && !byHand ? null : (
            <PressScale
              onPress={() => onSetDone(unit.id, !done)}
              accessibilityRole="button"
              containerStyle={s.markWrap}
              style={s.mark}
              hitSlop={6}
            >
              <Text style={s.markText}>{done ? 'Mark as not done' : 'Mark as done'}</Text>
            </PressScale>
          )}
        </View>
      ) : null}
    </View>
  );
}

function TopicRow({
  topic,
  ink,
  chipBg,
  bookTitle,
  onOpenPage,
}: {
  topic: OutlineTopic;
  ink: string;
  chipBg: string;
  bookTitle: (id: string | null) => string | null;
  onOpenPage: (bookId: string, page: number) => void;
}) {
  const learned = topic.learnedOn !== null;
  const title = bookTitle(topic.bookId);
  const pages =
    topic.pageFrom !== null
      ? topic.pageTo !== null && topic.pageTo !== topic.pageFrom
        ? `p. ${topic.pageFrom}–${topic.pageTo}`
        : `p. ${topic.pageFrom}`
      : null;
  return (
    <View style={s.topic}>
      <View style={s.topicMark}>
        {learned ? (
          <View style={s.topicTick}>
            <Svg width={10} height={10} viewBox="0 0 24 24">
              <Path d="m5.5 12.5 4 4 9-9" stroke="#FFFFFF" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
          </View>
        ) : (
          <View style={s.topicDot} />
        )}
      </View>
      <View style={s.topicText}>
        <Text style={s.topicTitle}>{topic.title}</Text>
        {title && pages && topic.bookId && topic.pageFrom !== null ? (
          <PressScale
            onPress={() => onOpenPage(topic.bookId as string, topic.pageFrom as number)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${title} at ${pages}`}
            containerStyle={s.chipWrap}
            style={[s.chip, { backgroundColor: chipBg }]}
            hitSlop={4}
          >
            <Text style={[s.chipText, { color: ink }]} numberOfLines={1}>
              {title} · {pages}
            </Text>
          </PressScale>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  loading: { paddingVertical: 60, alignItems: 'center' },
  change: { paddingHorizontal: 6, paddingVertical: 8 },
  changeText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.purple },
  hero: {
    marginTop: 16,
    minHeight: 96,
    borderRadius: 26,
    backgroundColor: look.periwinkle,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden',
  },
  heroRings: { position: 'absolute', right: -40, top: -36 },
  ringText: { fontFamily: font.medium, fontSize: 15, lineHeight: 19, color: '#FFFFFF' },
  heroText: { flex: 1, gap: 2 },
  heroBig: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: '#FFFFFF' },
  heroSub: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: 'rgba(255,255,255,0.85)' },
  labRight: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  units: { overflow: 'hidden' },
  unitRow: { paddingLeft: 14, paddingVertical: 12 },
  // DoneTick carries a 6 margin of its own (FBook); a fixed box keeps every title on one line.
  unitMark: { width: 28, height: 28, alignItems: 'flex-start', justifyContent: 'center', overflow: 'visible' },
  unitText: { flex: 1, minWidth: 0, gap: 2, marginLeft: 0 },
  doneTitle: { color: colors.muted },
  topics: { paddingLeft: 56, paddingRight: 16, paddingBottom: 14, gap: 12 },
  topic: { flexDirection: 'row', gap: 10 },
  topicMark: { width: 16, height: 19, alignItems: 'center', justifyContent: 'center' },
  topicTick: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: '#D3CFDC' },
  topicText: { flex: 1, minWidth: 0, gap: 6, alignItems: 'flex-start' },
  topicTitle: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.ink },
  chipWrap: { maxWidth: '100%' },
  chip: { height: 26, borderRadius: 13, paddingHorizontal: 10, justifyContent: 'center' },
  chipText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  markWrap: { alignSelf: 'flex-start', marginTop: 2 },
  mark: { paddingVertical: 6, paddingRight: 6 },
  markText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17, color: colors.purple },
});
