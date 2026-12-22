import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Rect } from 'react-native-svg';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { useHeaderScrim } from '../StatusScrim';
import { PressScale, Rise } from '../home/homeMotion';
import { clockLabel, dayLabel } from '../../state/studyCall';
import { mbbsTone, nmcCode, nmcSubjectCode } from '../../state/mbbs';
import { PackTopic } from '../../state/studyPack';
import { Subject, TodaysClass } from '../../state/syllabus';
import { colors, look } from '../../theme';
import { StudyPhoto } from '../../utils/studyPhotos';
import { BottomBar, font, Glyph, PrimaryButton, Sparkle, Spinner } from '../study/ui';
import { Art, toneFor } from '../books/bookArt';
import { pagesLabel } from '../books/chapterStatus';
import { ContinueBar } from '../books/ContinueBar';
import { NextUp } from '../../state/books';

/**
 * Board LLearned (6 Dec): "What you learned today". The snapped notebook
 * pages fan out on the periwinkle header with the yellow Snap tile after
 * them. The pages are read as soon as they are snapped (screens/PackScreen),
 * and each topic found in them is a row of one list: its subject, its NMC code
 * ("AN 10") and the matching pages of the student's own book. Today's
 * classes' next topics follow. Tap a row to leave it out; "+" types one
 * more. "Make notes and MCQs" sends the kept ones on. A chapter part-way
 * through comes first, until a page is snapped: its next pages, in one tap.
 */

/** The most notebook pages `read-study` reads at once. */
export const MAX_NOTEBOOK_PAGES = 6;

/** What the pages' read looks like to this screen (PackScreen runs it). */
export type PagesRead = {
  status: 'idle' | 'reading' | 'done' | 'unreadable' | 'failed';
  topics: PackTopic[];
  error: string | null;
  /** A network-type failure: "Try again" reads the same pages again. */
  canRetry: boolean;
};

type Props = {
  topInset: number;
  bottomInset: number;
  photos: StudyPhoto[];
  onSnap: () => void;
  onRemovePhoto: (index: number) => void;
  /** DEV_PREVIEW only: cards left out as the screen opens. */
  initialDropped?: string[];
  read: PagesRead;
  onRetryRead: () => void;
  onSnapAgain: () => void;
  /** The chapter to go on with (its next pages); null when none is part-way. */
  nextUp: NextUp | null;
  onContinue: () => void;
  /** Today's classes with their next topics; null while loading. */
  classes: TodaysClass[] | null;
  subjects: Subject[];
  /** Syllabus unit id → its title (for the NMC code). */
  unitTitles: Record<string, string>;
  /** Syllabus unit id → "BD Chaurasia Vol 1 · p. 59–74". */
  bookLines: Record<string, string>;
  /** "Reading your pages" / "Making your pack" while it runs. */
  making: string | null;
  error: string | null;
  onClose: () => void;
  onMake: (topics: PackTopic[]) => void;
};

/** Board-only colours (CSSN in learnbuild.py). */
const L = {
  head: ['#6C80F6', '#7479EE', '#7A70E9'] as const,
  glass: 'rgba(255,255,255,0.18)',
  snap: ['#FDD348', '#FFCD4D', '#FFC23F'] as const,
  bookInk: '#4A4757',
  offTitle: '#8E8A99',
  offRing: '#C9C4D6',
  remove: 'rgba(21,21,26,0.55)',
} as const;

/** The fan on the header: each page's tilt and drop (board `.n-fan`). */
const TILT = [-8, -1, 7, -4, 3, -6];
const DROP = [14, 4, 12, 8, 6, 10];

/**
 * One card. An MBBS topic with a unit is one card per unit (its NMC topic,
 * "Axilla, shoulder and scapular region"), holding every point of it that
 * was found; anything else is one card per topic.
 */
type Item = {
  key: string;
  topics: PackTopic[];
  subjectId: string | null;
  unitId: string | null;
  /** Shows the unit's title once it is known. */
  unit: boolean;
  /** The class's time, for a class topic. */
  meta: string | null;
};

const norm = (s: string) => s.trim().toLowerCase();

export function LearnedView({
  topInset,
  bottomInset,
  photos,
  onSnap,
  onRemovePhoto,
  initialDropped,
  read,
  onRetryRead,
  onSnapAgain,
  nextUp,
  onContinue,
  classes,
  subjects,
  unitTitles,
  bookLines,
  making,
  error,
  onClose,
  onMake,
}: Props) {
  const scrim = useHeaderScrim();
  const [dropped, setDropped] = useState<Set<string>>(() => new Set(initialDropped));
  const [added, setAdded] = useState<{ key: string; title: string }[]>([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const busy = making !== null;

  const subjectOrder = useMemo(() => subjects.map((s) => s.id), [subjects]);

  // Found in the pages first; then today's classes' next topics not found already.
  const { found, fromClasses } = useMemo(() => {
    const isMbbs = (subjectId: string | null | undefined) => {
      const subject = subjectId ? subjects.find((x) => x.id === subjectId) : undefined;
      return !!subject && nmcSubjectCode(subject) !== null;
    };
    const has = (list: Item[], t: PackTopic) =>
      list.some((i) => i.topics.some((x) => (!!t.topicId && x.topicId === t.topicId) || norm(x.title) === norm(t.title)));
    const place = (list: Item[], t: PackTopic, prefix: string, meta: string | null, also: Item[] = []) => {
      if (has(list, t) || has(also, t)) return;
      if (t.unitId && isMbbs(t.subjectId)) {
        const same = also.find((i) => i.unit && i.unitId === t.unitId) ?? list.find((i) => i.unit && i.unitId === t.unitId);
        if (same) {
          same.topics.push(t);
          return;
        }
        list.push({ key: `u:${t.unitId}`, topics: [t], subjectId: t.subjectId ?? null, unitId: t.unitId, unit: true, meta });
        return;
      }
      list.push({ key: `${prefix}:${t.topicId ?? norm(t.title)}`, topics: [t], subjectId: t.subjectId ?? null, unitId: t.unitId ?? null, unit: false, meta });
    };
    const f: Item[] = [];
    if (photos.length > 0) for (const t of read.topics) place(f, { ...t, from: 'notebook' }, 'n', null);
    const c: Item[] = [];
    for (const k of classes ?? []) {
      for (const t of k.topics) {
        place(c, { title: t.title, subjectId: k.subjectId, unitId: t.unitId, topicId: t.topicId, from: 'picked' }, 'c', clockLabel(k.startsAt), f);
      }
    }
    return { found: f, fromClasses: c };
  }, [photos.length, read.topics, classes, subjects]);
  const typed: Item[] = added.map((a) => ({
    key: a.key,
    topics: [{ title: a.title, subjectId: null, from: 'picked' as const }],
    subjectId: null,
    unitId: null,
    unit: false,
    meta: null,
  }));

  const kept = [...found, ...fromClasses, ...typed].filter((i) => !dropped.has(i.key)).flatMap((i) => i.topics);
  const canMake = (photos.length > 0 || kept.length > 0) && !busy;

  function toggle(key: string) {
    setDropped((d) => {
      const next = new Set(d);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function addTopic() {
    const title = draft.trim();
    setTyping(false);
    setDraft('');
    if (!title) return;
    setAdded((a) => [...a, { key: `a:${Date.now()}`, title: title.slice(0, 120) }]);
  }

  function card(i: Item, first: boolean) {
    const subject = i.subjectId ? subjects.find((x) => x.id === i.subjectId) ?? null : null;
    const unitTitle = i.unitId ? unitTitles[i.unitId] : undefined;
    const mbbs = subject ? mbbsTone(subject) : null;
    const tone = subject ? (mbbs ? { bg: mbbs.pale, ink: mbbs.ink } : toneFor(subject.id, subjectOrder)) : null;
    const title = i.unit && unitTitle ? unitTitle : i.topics[0].title;
    return (
      <TopicRow
        key={i.key}
        first={first}
        title={title}
        on={!dropped.has(i.key)}
        onToggle={() => toggle(i.key)}
        subject={subject && tone ? { name: subject.name, ...tone } : null}
        code={subject && unitTitle ? nmcCode(subject, unitTitle) : null}
        meta={i.meta}
        book={i.unitId ? bookLines[i.unitId] ?? null : null}
      />
    );
  }

  // The list's last row; purple, because it is an action.
  const addRow = (divider: boolean) => (
    <View>
      {divider ? <View style={s.sep} /> : null}
      {typing ? (
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={addTopic}
          onBlur={addTopic}
          autoFocus
          returnKeyType="done"
          placeholder="Topic"
          placeholderTextColor={look.soft}
          style={s.topicInput}
          accessibilityLabel="New topic"
        />
      ) : (
        <PressScale
          onPress={() => {
            setDraft('');
            setTyping(true);
          }}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Add a topic"
          to={0.98}
          style={s.addRow}
        >
          <View style={s.addPlus}>
            <Art name="plus" size={15} color={colors.purple} strokeWidth={2.4} />
          </View>
          <Text style={s.addText}>Add a topic</Text>
        </PressScale>
      )}
    </View>
  );

  const keptFound = found.filter((i) => !dropped.has(i.key)).length;
  const keptClasses = fromClasses.filter((i) => !dropped.has(i.key)).length;
  const classesShown = classes === null || fromClasses.length > 0;
  // The "+" row ends whichever list comes last.
  const addInFound = photos.length > 0 && !classesShown;

  return (
    <View style={s.flex}>
      <KeyboardAvoider style={s.flex}>
        <ScrollView
          {...scrim.scroll}
          contentContainerStyle={{ paddingBottom: bottomInset + 130 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient colors={L.head} locations={[0, 0.62, 1]} style={[s.head, photos.length > 0 && s.headFan, { paddingTop: topInset + 16 }]}>
            <View style={s.deco} pointerEvents="none">
              <View style={s.decoInner} />
            </View>
            <View style={s.top}>
              <PressScale onPress={onClose} disabled={busy} accessibilityRole="button" accessibilityLabel="Close" to={0.94} style={s.glassBtn}>
                <Glyph name="close" size={20} color="#FFFFFF" strokeWidth={2.2} />
              </PressScale>
              <View style={s.glass} accessible accessibilityLabel={`Today, ${dayLabel()}`}>
                <CalendarMark />
                <Text style={s.glassText}>{dayLabel()}</Text>
              </View>
            </View>
            <Text style={s.title} accessibilityRole="header">
              What you learned today
            </Text>

            {photos.length === 0 ? (
              <Rise delay={60}>
                <PressScale onPress={onSnap} disabled={busy} accessibilityRole="button" accessibilityLabel="Snap your notes" style={s.bigSnap}>
                  <LinearGradient colors={L.snap} locations={[0, 0.5, 1]} style={s.bigSnapFill}>
                    <View style={s.bigSnapIcon}>
                      <Art name="camera" size={26} color={look.navy} strokeWidth={2.1} />
                    </View>
                    <Text style={s.bigSnapText}>Snap your notes</Text>
                  </LinearGradient>
                </PressScale>
              </Rise>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.fanScroll} contentContainerStyle={s.fan}>
                <View style={s.pages}>
                  {photos.map((p, i) => (
                    <View
                      key={p.uri + i}
                      style={[s.slot, i === photos.length - 1 && s.slotLast, { zIndex: i === 1 ? 7 : i }]}
                    >
                      <View style={[s.page, { marginTop: DROP[i % DROP.length], transform: [{ rotate: `${TILT[i % TILT.length]}deg` }] }]}>
                        <Image source={{ uri: p.uri }} style={s.pageImg} accessibilityLabel={`Page ${i + 1}`} />
                        <View style={s.no}>
                          <Text style={s.noText}>{i + 1}</Text>
                        </View>
                        <Pressable
                          onPress={() => onRemovePhoto(i)}
                          disabled={busy}
                          hitSlop={11}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove page ${i + 1}`}
                          style={({ pressed }) => [s.remove, pressed && { opacity: 0.7 }]}
                        >
                          <Glyph name="close" size={12} color="#FFFFFF" strokeWidth={2.6} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
                {photos.length < MAX_NOTEBOOK_PAGES ? (
                  <PressScale onPress={onSnap} disabled={busy} accessibilityRole="button" accessibilityLabel="Snap another page" style={s.snap}>
                    <LinearGradient colors={L.snap} locations={[0, 0.5, 1]} style={s.snapFill}>
                      <Art name="camera" size={22} color={look.navy} strokeWidth={2.1} />
                      <Text style={s.snapText}>Snap</Text>
                    </LinearGradient>
                  </PressScale>
                ) : null}
              </ScrollView>
            )}
          </LinearGradient>

          <View onLayout={scrim.onEdgeLayout} style={s.sheet}>
            {error ? <Note text={error} /> : null}

            {nextUp && photos.length === 0 ? (
              <Rise style={s.next}>
                <ContinueBar
                  title="Continue"
                  name={nextUp.topic.title}
                  end={pagesLabel(nextUp.from, nextUp.to)}
                  label={`Continue with ${nextUp.topic.title}, ${pagesLabel(nextUp.from, nextUp.to)}`}
                  onPress={onContinue}
                  disabled={busy}
                />
              </Rise>
            ) : null}

            {photos.length > 0 ? (
              <>
                <View style={s.lab}>
                  <Text style={s.h2} accessibilityRole="header">
                    Found in your pages
                  </Text>
                  {found.length > 0 ? (
                    <Text style={s.cnt}>
                      {keptFound} of {found.length} {found.length === 1 ? 'topic' : 'topics'}
                    </Text>
                  ) : null}
                </View>
                {read.status === 'reading' ? (
                  <View style={s.reading} accessibilityRole="progressbar" accessibilityLabel="Reading your pages">
                    <Spinner size={18} light={false} />
                    <Text style={s.readingText}>Reading your pages</Text>
                  </View>
                ) : null}
                {read.status === 'unreadable' ? (
                  <Note text="Couldn't read those pages." action="Snap again" onAction={onSnapAgain} disabled={busy} />
                ) : null}
                {read.status === 'failed' ? (
                  <Note
                    text={read.error ?? "Couldn't read those pages."}
                    action={read.canRetry ? 'Try again' : undefined}
                    onAction={onRetryRead}
                    disabled={busy}
                  />
                ) : null}
                {found.length > 0 || addInFound ? (
                  <Rise delay={40}>
                    <View style={s.group}>
                      {[...found, ...(addInFound ? typed : [])].map((i, k) => card(i, k === 0))}
                      {addInFound ? addRow(found.length + typed.length > 0) : null}
                    </View>
                  </Rise>
                ) : null}
              </>
            ) : null}

            {classesShown || photos.length === 0 ? (
              <>
                <View style={[s.lab, photos.length > 0 && s.labAfter]}>
                  <Text style={s.h2} accessibilityRole="header">
                    {classesShown ? "From today's classes" : 'Topics'}
                  </Text>
                  {fromClasses.length > 0 ? (
                    <Text style={s.cnt}>
                      {keptClasses} of {fromClasses.length} {fromClasses.length === 1 ? 'topic' : 'topics'}
                    </Text>
                  ) : null}
                </View>
                {classes === null ? (
                  <View style={s.reading}>
                    <Spinner size={18} light={false} />
                  </View>
                ) : null}
                <Rise delay={40}>
                  <View style={s.group}>
                    {[...fromClasses, ...typed].map((i, k) => card(i, k === 0))}
                    {addRow(fromClasses.length + typed.length > 0)}
                  </View>
                </Rise>
              </>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoider>
      {/* Behind the clock once the sheet reaches it (the clock turns dark). */}
      {scrim.node}

      <BottomBar bottomInset={bottomInset}>
        <PrimaryButton
          label={making ?? 'Make notes and MCQs'}
          onPress={() => onMake(kept)}
          disabled={!canMake && !busy}
          loading={busy}
          leading={<Sparkle size={18} color={look.sun} />}
          style={s.flex}
        />
      </BottomBar>
    </View>
  );
}

/**
 * `.n-topic` as one row of a list (one white card per list, not one per
 * topic): kept = a navy tick, left out = an empty ring and the row faded.
 * One coloured pill (the subject); the NMC code and the class time are plain
 * text after it; the book's pages are a line of their own.
 */
function TopicRow({
  first,
  title,
  on,
  onToggle,
  subject,
  code,
  meta,
  book,
}: {
  first: boolean;
  title: string;
  on: boolean;
  onToggle: () => void;
  subject: { name: string; bg: string; ink: string } | null;
  code: string | null;
  meta: string | null;
  book: string | null;
}) {
  const facts = [code, meta].filter(Boolean).join(' · ');
  return (
    <View>
      {first ? null : <View style={s.sep} />}
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={[title, subject?.name, code, book].filter(Boolean).join(', ')}
        style={({ pressed }) => [s.topic, pressed && { opacity: 0.85 }]}
      >
        <View style={s.tt}>
          <Text style={[s.ttText, !on && { color: L.offTitle }]}>{title}</Text>
          <View style={[s.ok, !on && s.okOff]}>
            {on ? <Glyph name="check" size={13} color="#FFFFFF" strokeWidth={3.2} /> : null}
          </View>
        </View>
        {subject || facts ? (
          <View style={[s.chips, !on && s.faded]}>
            {subject ? (
              <View style={[s.chip, { backgroundColor: subject.bg }]}>
                <Text style={[s.chipText, { color: subject.ink }]} numberOfLines={1}>
                  {subject.name}
                </Text>
              </View>
            ) : null}
            {facts ? <Text style={s.meta}>{facts}</Text> : null}
          </View>
        ) : null}
        {book ? (
          <View style={[s.book, !on && s.faded]}>
            <Glyph name="book" size={14} color={colors.muted} strokeWidth={1.9} />
            <Text style={s.bookText} numberOfLines={2}>
              {book}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

/** A quiet inline note on the sheet, with one way out. */
function Note({ text, action, onAction, disabled }: { text: string; action?: string; onAction?: () => void; disabled?: boolean }) {
  return (
    <View style={s.note} accessibilityRole="alert">
      <Text style={s.noteText}>{text}</Text>
      {action && onAction ? (
        <PressScale onPress={onAction} disabled={disabled} hitSlop={4} accessibilityRole="button" accessibilityLabel={action} style={s.noteBtn}>
          <Text style={s.noteBtnText}>{action}</Text>
        </PressScale>
      ) : null}
    </View>
  );
}

/** `ab.P_CAL`, 14 px white. */
function CalendarMark() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
      <Rect x={4} y={5.5} width={16} height={14.5} rx={3} stroke="#FFFFFF" strokeWidth={2} />
      <Path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  head: { paddingHorizontal: 20, paddingBottom: 46, overflow: 'hidden' },
  headFan: { paddingBottom: 34 },
  deco: {
    position: 'absolute',
    right: -158,
    top: -188,
    width: 396,
    height: 396,
    borderRadius: 198,
    backgroundColor: 'rgba(255,255,255,0.035)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  decoInner: { width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.07)' },
  top: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glassBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: L.glass,
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glass: {
    height: 32,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: 16,
    backgroundColor: L.glass,
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  glassText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: '#FFFFFF' },
  title: { marginTop: 14, fontFamily: font.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.4, color: '#FFFFFF' },

  bigSnap: { marginTop: 18, height: 116, borderRadius: 24, boxShadow: '0 12px 22px rgba(154,100,0,0.22)' },
  bigSnapFill: { flex: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 8 },
  bigSnapIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigSnapText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: look.navy },

  fanScroll: { marginTop: 18, marginHorizontal: -20, overflow: 'visible' },
  // 12 px more than the board's 124 so the tilted pages and their shadows aren't cut off; the header's bottom padding gives it back.
  fan: { flexGrow: 1, justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 20, height: 136, gap: 14 },
  pages: { flexDirection: 'row', paddingLeft: 6 },
  slot: { width: 80, height: 136 },
  slotLast: { width: 84 },
  page: {
    width: 82,
    height: 106,
    borderRadius: 9,
    backgroundColor: '#FFFDF4',
    boxShadow: '0 12px 22px rgba(40,36,110,0.30)',
  },
  pageImg: { width: 82, height: 106, borderRadius: 9 },
  no: {
    position: 'absolute',
    left: 6,
    top: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noText: { fontFamily: font.semiBold, fontSize: 12, lineHeight: 15, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  remove: {
    position: 'absolute',
    right: 5,
    top: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: L.remove,
    alignItems: 'center',
    justifyContent: 'center',
  },
  snap: { marginTop: 8, width: 74, height: 106, borderRadius: 18, boxShadow: '0 12px 22px rgba(154,100,0,0.22)' },
  snapFill: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 6 },
  snapText: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, color: look.navy },

  sheet: {
    marginTop: -28,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  next: { marginBottom: 24 },
  lab: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginHorizontal: 2, marginBottom: 10 },
  labAfter: { marginTop: 24 },
  h2: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  cnt: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  reading: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 4 },
  readingText: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.muted },
  // One card per list ("fewer cards"); the rows inside it are split by an inset hairline.
  group: {
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 8px 22px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  sep: { height: 1, marginLeft: 14, backgroundColor: look.hairline },
  topic: { paddingTop: 14, paddingHorizontal: 14, paddingBottom: 13 },
  tt: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  ttText: { flex: 1, fontFamily: font.medium, fontSize: 14.5, lineHeight: 20, color: colors.ink },
  ok: { width: 26, height: 26, borderRadius: 13, backgroundColor: look.navy, alignItems: 'center', justifyContent: 'center' },
  okOff: { backgroundColor: '#FFFFFF', boxShadow: `inset 0 0 0 1.75px ${L.offRing}` },
  chips: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  faded: { opacity: 0.6 },
  chip: { height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: 'center', maxWidth: '100%' },
  chipText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  meta: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.muted, marginLeft: 2, fontVariant: ['tabular-nums'] },
  book: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  bookText: { flex: 1, fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: L.bookInk },

  addRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  addPlus: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.purpleSoft, alignItems: 'center', justifyContent: 'center' },
  addText: { fontFamily: font.medium, fontSize: 14.5, lineHeight: 20, color: colors.purple },
  topicInput: {
    height: 52,
    paddingHorizontal: 14,
    fontFamily: font.medium,
    fontSize: 14.5,
    color: colors.ink,
  },

  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.redSoft,
    borderRadius: 18,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 8,
    minHeight: 56,
    marginBottom: 10,
  },
  noteText: { flex: 1, fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.redText },
  noteBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteBtnText: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: colors.redText },
});
