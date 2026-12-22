import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NAV_HEIGHT, navBottom } from '../BottomNav';
import { useHeaderScrim } from '../StatusScrim';
import { PressScale, Rise } from '../home/homeMotion';
import { Book } from '../../state/books';
import { makeMistakeRewords } from '../../state/mistakeRewords';
import { makeMistakeTricks } from '../../state/mistakeTricks';
import { countMistakes } from '../../state/mistakes';
import { useAuth } from '../../state/AuthProvider';
import { useFirstDay } from '../../state/firstStart';
import { isMedCourse } from '../../state/mbbs';
import { useNavigation } from '../../state/NavigationProvider';
import { useOptionalProject } from '../../state/ProjectRepository';
import { Pack, packApi } from '../../state/studyPack';
import { loadTricks } from '../../state/tricks';
import { useKnownCounts } from '../../state/knownCounts';
import { useSyllabusPercent } from '../../state/weekStats';
import { daysUntil, ymd } from '../../state/deadlines';
import { colors, look } from '../../theme';
import { formatShortDate, formatTime } from '../../utils/dates';
import { Chapter, chapterParts, kindsLine, partDone } from './chapters';
import { FrontIcon, FrontIconName } from './frontIcons';
import { Ring, subjectHues } from './frontParts';
import { ClassSetsCard, useSharedSets } from './ClassSets';
import { GroupWork } from './GroupWork';
import { LastOpened } from './lastOpened';
import { fetchUpcomingExams, useBooks, useUpcomingExams } from './studyFacts';
import { card, ErrorNote, font } from './ui';

/**
 * Board TStudy2, the Study tab's first screen: the periwinkle header with
 * "Friend's code" and the two action cards (Snap your notes, Practise
 * questions), then on the sheet: the chapter you were on (Continue), My
 * subjects (from the syllabus), Books / Notes / Syllabus / Exams / Mistakes /
 * Tricks (board PrepStudy, 8 Dec), each only once it holds something (22 Dec),
 * and Group work.
 *
 * On a new student's first day (22 Dec) it is shorter: the first five
 * questions with their mistakes, My subjects, and one row for friends.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  /** Null while loading. */
  chapters: Chapter[] | null;
  lastOpened: LastOpened | null;
  error: string | null;
  onJoin: () => void;
  onPractise: () => void;
  onNotes: () => void;
  /** The Mistakes notebook (MistakesView). */
  onMistakes: () => void;
  onOpenChapter: (chapter: Chapter) => void;
};

export function StudyFront({
  topInset,
  bottomInset,
  chapters,
  lastOpened,
  error,
  onJoin,
  onPractise,
  onNotes,
  onMistakes,
  onOpenChapter,
}: Props) {
  const { openPack, openAgent, packRoute, agentRoutes } = useNavigation();
  // Read again whenever the books / syllabus / pack screens close.
  const packOpen = packRoute !== null;
  const userId = useAuth().session?.user.id;
  const first = useFirstDay(userId, packOpen);
  const hasProject = useOptionalProject() !== null;
  const firstDay = first && !hasProject ? first : null;
  const syllabus = useSyllabusPercent(!packOpen, packOpen);
  const books = useBooks(packOpen);
  const exams = useUpcomingExams(agentRoutes.length);
  // Sets shared with you (0042): read again when a set or the books close.
  const sharedSets = useSharedSets(packOpen);
  const [pack, setPack] = useState<Pack | null>(null);
  useEffect(() => {
    if (packOpen) return;
    let alive = true;
    void packApi.today().then((out) => alive && setPack(out.ok ? out.data : null));
    return () => {
      alive = false;
    };
  }, [packOpen]);

  // The Mistakes and Tricks tiles' counts: read again whenever the pack screens close.
  const [mistakes, setMistakes] = useState<number | null>(null);
  const [tricks, setTricks] = useState<number | null>(null);
  useEffect(() => {
    if (packOpen) return;
    let alive = true;
    void countMistakes().then((n) => alive && setMistakes(n));
    void loadTricks().then((out) => alive && setTricks(out.ok ? out.data.length : null));
    // A trick for each mistake missed twice (in the background); the count follows.
    void makeMistakeTricks().then((made) => {
      if (made > 0 && alive) void loadTricks().then((out) => alive && out.ok && setTricks(out.data.length));
    });
    // New words for mistakes before they come back (in the background).
    void makeMistakeRewords();
    return () => {
      alive = false;
    };
  }, [packOpen]);

  // Snap your notes: the same as the pack card's tap.
  function snap() {
    openPack(pack ? { name: 'pack', packId: pack.id, step: pack.doneAt ? 'done' : undefined } : { name: 'learned' });
  }

  const scrim = useHeaderScrim();
  const continueChapter = chapters && chapters.length > 0 ? chapters.find((c) => c.key === lastOpened?.key) ?? chapters[0] : null;
  const continueAt = continueChapter && lastOpened?.key === continueChapter.key ? lastOpened.at : null;
  const hasUnits = syllabus ? syllabus.subjects.some((x) => x.units > 0) : null;

  // Each tile's number, the last known one until this visit's read lands.
  // Null = not known (the list also comes back empty when it couldn't be read).
  const counts = useKnownCounts('study', userId, {
    books: books ? books.length : null,
    notes: chapters && !error ? chapters.filter((c) => c.notesFrom !== null).length : null,
    // -1: no syllabus yet. 0% is one that is there and not started.
    syllabus: syllabus ? (hasUnits ? (syllabus.percent ?? 0) : -1) : null,
    exams: exams ? exams.count : null,
    mistakes,
    tricks,
  });
  // Tapped before this visit's read has landed: read them first (not "Add an exam" for someone who has one).
  function openExams() {
    void Promise.resolve(exams ?? fetchUpcomingExams().catch(() => null)).then((e) => openAgent(e?.nextId ? { name: 'exam', examId: e.nextId } : { name: 'examAdd' }));
  }
  // Only what holds something (22 Dec): books and exams are added from "+", the syllabus from My subjects.
  const tiles = (
    [
      { key: 'books', label: 'Books', icon: 'book', hue: SKY, onPress: () => openPack({ name: 'books' }) },
      { key: 'notes', label: 'Notes', icon: 'note', hue: BUTTER, onPress: onNotes },
      { key: 'syllabus', label: 'Syllabus', icon: 'checkCircle', hue: MINT, onPress: () => openPack({ name: hasUnits === false ? 'syllabus' : 'mySyllabus' }) },
      {
        key: 'exams',
        label: 'Exams',
        icon: 'paper',
        hue: CORAL,
        onPress: openExams,
      },
      { key: 'mistakes', label: 'Mistakes', icon: 'retry', hue: LAV, onPress: onMistakes },
      { key: 'tricks', label: 'Tricks', icon: 'bulb', hue: PEACH, onPress: () => openPack({ name: 'tricks' }) },
    ] as { key: keyof typeof counts; label: string; icon: FrontIconName; hue: Hue; onPress: () => void }[]
  ).filter((t) => (t.key === 'syllabus' ? (counts.syllabus ?? -1) >= 0 : (counts[t.key] ?? 0) > 0));

  return (
    <>
    <ScrollView
      contentContainerStyle={{ paddingBottom: navBottom(bottomInset) + NAV_HEIGHT + 24 }}
      showsVerticalScrollIndicator={false}
      {...scrim.scroll}
    >
      <LinearGradient
        colors={['#6C80F6', '#7479EE', '#7A70E9']}
        locations={[0, 0.62, 1]}
        style={[styles.head, { paddingTop: topInset + 24 }]}
      >
        <View style={styles.headDeco} pointerEvents="none">
          <View style={styles.headDecoInner} />
        </View>
        <Rise>
          <View style={styles.titleRow}>
            <Text style={styles.h1} accessibilityRole="header">
              Study
            </Text>
            <PressScale
              onPress={onJoin}
              accessibilityRole="button"
              accessibilityLabel="Friend's code"
              style={styles.glass}
            >
              <FrontIcon name="team" size={16} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.glassText}>Friend's code</Text>
            </PressScale>
          </View>
        </Rise>
        <View style={styles.acts}>
          <Rise delay={40} style={styles.actWrap}>
            <ActionCard
              label={'Snap your\nnotes'}
              a11y="Snap your notes"
              icon="camera"
              circle="#FFCD4D"
              ink={look.navy}
              lip="#FFCD4D"
              onPress={snap}
            />
          </Rise>
          <Rise delay={80} style={styles.actWrap}>
            <ActionCard
              label={'Practise\nquestions'}
              a11y="Practise questions"
              icon="list"
              circle={colors.green}
              ink="#FFFFFF"
              lip={colors.green}
              iconStroke={2.2}
              onPress={onPractise}
            />
          </Rise>
        </View>
      </LinearGradient>

      <View onLayout={scrim.onEdgeLayout} style={styles.sheet}>
        {error ? <ErrorNote text={error} style={styles.error} /> : null}

        {continueChapter && firstDay ? (
          <Rise delay={60}>
            <FirstCard chapter={continueChapter} mistakes={mistakes} onPress={() => onOpenChapter(continueChapter)} onMistakes={onMistakes} />
          </Rise>
        ) : continueChapter ? (
          <Rise delay={60}>
            <ContinueCard chapter={continueChapter} at={continueAt} onPress={() => onOpenChapter(continueChapter)} />
          </Rise>
        ) : null}

        {sharedSets && sharedSets.length > 0 ? (
          <Rise delay={80}>
            <ClassSetsCard sets={sharedSets} onOpen={(set) => openPack({ name: 'sharedSet', quizId: set.quizId })} />
          </Rise>
        ) : null}

        {syllabus ? (
          <Rise delay={100} style={firstDay && continueChapter ? styles.firstGap : undefined}>
            <SubjectsCard
              subjects={syllabus.subjects}
              books={books}
              // MBBS, BAMS and BHMS have theirs ready to pick by year.
              onOpen={(route) => openPack(route.name === 'syllabus' && isMedCourse(firstDay?.track) ? { name: 'courseSyllabus' } : route)}
            />
          </Rise>
        ) : null}

        {firstDay ? (
          <Rise delay={140} style={styles.firstFriends}>
            <PressScale onPress={() => openPack({ name: 'groups' })} accessibilityRole="button" style={[card, styles.friends]}>
              <View style={styles.friendsPlus}>
                <FrontIcon name="plus" size={20} color="#5A5FD6" strokeWidth={2} />
              </View>
              <Text style={[styles.sname, styles.stext]} numberOfLines={1}>
                Study with friends
              </Text>
              <FrontIcon name="chevron" size={18} color="#B5B1C2" strokeWidth={2.2} />
            </PressScale>
          </Rise>
        ) : (
          <>
            {tiles.length > 0 ? (
              <View style={styles.lib}>
                {tiles.map((t, i) => (
                  <Tile
                    key={t.key}
                    label={t.label}
                    value={t.key === 'syllabus' ? `${counts.syllabus}%` : String(counts[t.key])}
                    icon={t.icon}
                    hue={t.hue}
                    delay={140 + i * 30}
                    onPress={t.onPress}
                  />
                ))}
              </View>
            ) : null}

            <Rise delay={320}>
              <View style={styles.lab}>
                <Text style={styles.h2} accessibilityRole="header">
                  Group work
                </Text>
              </View>
              <GroupWork />
            </Rise>
          </>
        )}
      </View>
    </ScrollView>
    {/* Behind the clock once the sheet reaches it (the clock turns dark). */}
    {scrim.node}
    </>
  );
}

/* ------------------------------------------------------------------ */

function ActionCard({
  label,
  a11y,
  icon,
  circle,
  ink,
  lip,
  iconStroke = 2,
  onPress,
}: {
  label: string;
  a11y: string;
  icon: FrontIconName;
  circle: string;
  ink: string;
  lip: string;
  iconStroke?: number;
  onPress: () => void;
}) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={[styles.act, { boxShadow: `0 4px 0 ${lip}, 0 16px 28px rgba(40,36,110,0.22)` }]}
    >
      <View style={[styles.ic, { backgroundColor: circle }]}>
        <FrontIcon name={icon} size={22} color={ink} strokeWidth={iconStroke} />
      </View>
      <Text style={styles.actText}>{label}</Text>
    </PressScale>
  );
}

/** "Opened today, 4:10 PM" · "Opened yesterday, 9:05 AM" · "Opened 3 Dec". */
function openedLine(iso: string): string {
  const at = new Date(iso);
  const now = new Date();
  const days = daysUntil(ymd(at), now);
  if (days === 0) return `Opened today, ${formatTime(at)}`;
  if (days === -1) return `Opened yesterday, ${formatTime(at)}`;
  return `Opened ${formatShortDate(at, now)}`;
}

/**
 * `.v-cont`: the chapter's kinds and its state as tags, its title, when it
 * was opened, and two real numbers: quizzes tried out of its quizzes, and
 * its best MCQ score (else written marks, else its notes or questions).
 */
function ContinueCard({ chapter, at, onPress }: { chapter: Chapter; at: string | null; onPress: () => void }) {
  const steps = chapterParts(chapter).filter((p) => p.kind !== 'notes');
  const done = steps.filter(partDone).length;
  const status = steps.length > 0 && done === steps.length ? 'Done' : done > 0 ? 'In progress' : 'New';
  const statusTone =
    status === 'Done'
      ? { bg: colors.mint, ink: colors.mintText }
      : status === 'In progress'
        ? { bg: look.butter, ink: look.sunInk }
        : { bg: look.lavender, ink: look.lavenderInk };
  const kinds = kindsLine(chapter);

  const boxes: { label: string; value: string }[] = [];
  if (steps.length > 0) boxes.push({ label: 'Steps done', value: `${done} of ${steps.length}` });
  const tried = chapter.mcq.find((q) => q.bestScore != null);
  const triedWritten = chapter.written.find((w) => w.bestMarks != null);
  if (tried && tried.bestScore != null) {
    boxes.push({ label: 'MCQs right', value: `${tried.bestScore} of ${tried.questionCount}` });
  } else if (triedWritten && triedWritten.bestMarks != null) {
    boxes.push({ label: 'Marks', value: `${triedWritten.bestMarks} of ${triedWritten.totalMarks}` });
  } else if (chapter.notesFrom) {
    const n = chapter.notesFrom.noteCount;
    boxes.push({ label: 'Notes', value: `${n} ${n === 1 ? 'card' : 'cards'}` });
  } else if (chapter.mcq[0]) {
    boxes.push({ label: 'MCQs', value: `${chapter.mcq[0].questionCount} to try` });
  }

  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Continue ${chapter.title}, ${status}${at ? `, ${openedLine(at)}` : ''}`}
      style={[card, styles.cont]}
    >
      <View style={styles.tagRow}>
        {kinds ? (
          <View style={[styles.tag, { backgroundColor: chapter.tint.card }]}>
            <Text style={[styles.tagText, { color: chapter.tint.deco }]} numberOfLines={1}>
              {kinds}
            </Text>
          </View>
        ) : null}
        <View style={[styles.tag, { backgroundColor: statusTone.bg }]}>
          <Text style={[styles.tagText, { color: statusTone.ink }]}>{status}</Text>
        </View>
        <View style={styles.go}>
          <FrontIcon name="upRight" size={16} color={colors.ink} strokeWidth={2.2} />
        </View>
      </View>
      <Text style={styles.ct} numberOfLines={2}>
        {chapter.title}
      </Text>
      {at ? (
        <View style={styles.metaRow}>
          <FrontIcon name="calendar" size={14} color={colors.muted} strokeWidth={2} />
          <Text style={styles.metaText}>{openedLine(at)}</Text>
        </View>
      ) : null}
      {boxes.length > 0 ? (
        <View style={styles.boxes}>
          {boxes.map((b) => (
            <View key={b.label} style={styles.box}>
              <Text style={styles.boxLabel}>{b.label}</Text>
              <Text style={styles.boxValue}>{b.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </PressScale>
  );
}

/**
 * The first day's own card: the five questions from before the account, and
 * the wrong ones waiting in Mistakes. Two places to go, so two buttons beside
 * each other rather than one card that is a button.
 */
function FirstCard({
  chapter,
  mistakes,
  onPress,
  onMistakes,
}: {
  chapter: Chapter;
  mistakes: number | null;
  onPress: () => void;
  onMistakes: () => void;
}) {
  const kinds = kindsLine(chapter);
  const tried = chapter.mcq.find((q) => q.bestScore != null);
  return (
    <View style={[card, styles.cont]}>
      <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`Open ${chapter.title}${tried ? ', done' : ''}`}>
        <View style={styles.tagRow}>
          {kinds ? (
            <View style={[styles.tag, { backgroundColor: chapter.tint.card }]}>
              <Text style={[styles.tagText, { color: chapter.tint.deco }]} numberOfLines={1}>
                {kinds}
              </Text>
            </View>
          ) : null}
          {tried ? (
            <View style={[styles.tag, { backgroundColor: colors.mint }]}>
              <Text style={[styles.tagText, { color: colors.mintText }]}>Done</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.ct, styles.firstTitle]} numberOfLines={2}>
          {chapter.title}
        </Text>
      </PressScale>
      {tried ? (
        <View style={styles.boxes}>
          <PressScale
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`MCQs right, ${tried.bestScore} of ${tried.questionCount}`}
            containerStyle={styles.stext}
            style={styles.box}
          >
            <Text style={styles.boxLabel}>MCQs right</Text>
            <Text style={styles.boxValue}>{`${tried.bestScore} of ${tried.questionCount}`}</Text>
          </PressScale>
          {mistakes ? (
            <PressScale
              onPress={onMistakes}
              accessibilityRole="button"
              accessibilityLabel={`Mistakes, ${mistakes} to redo`}
              containerStyle={styles.stext}
              style={styles.box}
            >
              <Text style={styles.boxLabel}>Mistakes</Text>
              <Text style={styles.boxValue}>{`${mistakes} to redo`}</Text>
            </PressScale>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

type PackOpen = { name: 'book'; bookId: string } | { name: 'syllabus' };

/** `.v-subj`: one tinted row per subject of the syllabus, with its book, units and a ring. */
function SubjectsCard({
  subjects,
  books,
  onOpen,
}: {
  subjects: { subjectId: string; name: string; units: number; unitsDone: number; topics: number; topicsLearned: number }[];
  books: Book[] | null;
  onOpen: (route: PackOpen) => void;
}) {
  const hues = subjectHues(subjects.map((s) => s.name));
  return (
    <View style={[card, styles.subj]}>
      <View style={styles.subjHead}>
        <Text style={styles.h2} accessibilityRole="header">
          My subjects
        </Text>
        {subjects.length > 0 ? (
          <Text style={styles.cnt}>
            {subjects.length} {subjects.length === 1 ? 'subject' : 'subjects'}
          </Text>
        ) : null}
      </View>
      {subjects.length === 0 ? (
        <PressScale
          onPress={() => onOpen({ name: 'syllabus' })}
          accessibilityRole="button"
          accessibilityLabel="Add your syllabus"
          style={styles.srow}
        >
          <RowWash tint={look.lavender} />
          <View style={styles.sic}>
            <FrontIcon name="plus" size={20} color={look.periwinkle} strokeWidth={2} />
          </View>
          <View style={styles.stext}>
            <Text style={styles.sname} numberOfLines={1}>
              Add your syllabus
            </Text>
          </View>
          <FrontIcon name="chevron" size={18} color="#B5B1C2" strokeWidth={2.2} />
        </PressScale>
      ) : (
        subjects.map((s, i) => {
          const hue = hues[i];
          const linked =
            books?.find((b) => b.subjectId === s.subjectId && b.kind === 'textbook') ??
            books?.find((b) => b.subjectId === s.subjectId) ??
            null;
          const pct = s.topics > 0 ? Math.round((s.topicsLearned / s.topics) * 100) : 0;
          const units = s.units > 0 ? `${s.unitsDone} of ${s.units} ${s.units === 1 ? 'unit' : 'units'}` : null;
          const meta = [linked?.title, units].filter(Boolean).join(' · ');
          return (
            <PressScale
              key={s.subjectId}
              onPress={() => onOpen(linked ? { name: 'book', bookId: linked.id } : { name: 'syllabus' })}
              accessibilityRole="button"
              accessibilityLabel={`${s.name}, ${pct} percent learned${meta ? `, ${meta}` : ''}`}
              containerStyle={i > 0 ? styles.srowGap : undefined}
              style={styles.srow}
            >
              <RowWash tint={hue.tint} />
              <View style={styles.sic}>
                <FrontIcon name={hue.icon} size={20} color={hue.mark} strokeWidth={2} />
              </View>
              <View style={styles.stext}>
                <Text style={styles.sname} numberOfLines={1}>
                  {s.name}
                </Text>
                {meta ? (
                  <Text style={styles.smeta} numberOfLines={1}>
                    {meta}
                  </Text>
                ) : null}
              </View>
              <Ring size={44} percent={pct} mark={hue.mark} track={hue.tint} ink={hue.ink} />
            </PressScale>
          );
        })
      )}
    </View>
  );
}

/** The row's wash: its subject tint fading to white across the row. */
function RowWash({ tint }: { tint: string }) {
  return (
    <LinearGradient
      colors={[tint, '#FFFFFF']}
      locations={[0, 0.88]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}

type Hue = { top: string; bottom: string; ink: string };
const SKY: Hue = { top: '#E8F2FF', bottom: '#E1EEFF', ink: '#2B5FB0' };
const BUTTER: Hue = { top: '#FFF6DA', bottom: '#FFF1CC', ink: '#9A6400' };
const MINT: Hue = { top: '#E6F8EF', bottom: '#DDF3E8', ink: '#147A52' };
const CORAL: Hue = { top: '#FFEFEC', bottom: '#FFE9E7', ink: '#C4403B' };
// Board PrepStudy: Mistakes in the test lavender, Tricks in the trick card's peach.
const LAV: Hue = { top: '#F3F2FF', bottom: '#ECEBFF', ink: '#3F44B8' };
const PEACH: Hue = { top: '#FFF3EA', bottom: '#FFE8D9', ink: '#A8501A' };

/** `.v-tile`: a soft colour tile, the count and its word under it, its icon top right. */
function Tile({
  label,
  value,
  icon,
  hue,
  delay,
  onPress,
}: {
  label: string;
  value: string;
  icon: FrontIconName;
  hue: Hue;
  delay: number;
  onPress: () => void;
}) {
  return (
    <Rise delay={delay} style={styles.tileWrap}>
      <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`}>
        <LinearGradient colors={[hue.top, hue.bottom]} style={styles.tile}>
          {/* top right, as the rings on Today's tiles (owner, 7 Dec) */}
          <View style={styles.ti}>
            <FrontIcon name={icon} size={22} color={hue.ink} strokeWidth={2} />
          </View>
          <Text style={styles.tileValue}>{value}</Text>
          <Text style={styles.tileLabel}>{label}</Text>
        </LinearGradient>
      </PressScale>
    </Rise>
  );
}

const styles = StyleSheet.create({
  head: {
    paddingHorizontal: 20,
    paddingBottom: 56,
    overflow: 'hidden',
  },
  headDeco: {
    position: 'absolute',
    right: -144,
    top: -168,
    width: 396,
    height: 396,
    borderRadius: 198,
    backgroundColor: 'rgba(255,255,255,0.035)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headDecoInner: {
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  h1: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  glass: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  glassText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: '#FFFFFF',
  },
  acts: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  actWrap: {
    flex: 1,
  },
  act: {
    height: 124,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    padding: 14,
    justifyContent: 'space-between',
  },
  ic: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actText: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  sheet: {
    marginTop: -30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  error: {
    marginBottom: 16,
  },
  // The first day has few cards, so they stand further apart.
  firstGap: {
    marginTop: 16,
  },
  firstTitle: {
    marginTop: 8,
  },
  firstFriends: {
    marginTop: 32,
  },
  friends: {
    minHeight: 64,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  friendsPlus: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cont: {
    paddingTop: 14,
    paddingRight: 14,
    paddingBottom: 14,
    paddingLeft: 16,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tag: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    justifyContent: 'center',
    flexShrink: 1,
  },
  tagText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  go: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginLeft: 'auto',
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1px #ECEAF0, 0 4px 10px rgba(28,22,51,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ct: {
    marginTop: 6,
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  metaRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  boxes: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  box: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: '#F7F6FA',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  boxLabel: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  boxValue: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  subj: {
    marginTop: 16,
    paddingTop: 12,
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  subjHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingBottom: 10,
  },
  // Same as Today's "Due soon" and Focus's "This week".
  h2: {
    fontFamily: font.medium,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
  },
  cnt: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  srowGap: {
    marginTop: 8,
  },
  srow: {
    height: 68,
    borderRadius: 20,
    paddingLeft: 10,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    boxShadow: 'inset 0 0 0 1px rgba(17,17,17,0.04)',
    overflow: 'hidden',
  },
  sic: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 4px 10px rgba(28,22,51,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stext: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sname: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  smeta: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.muted,
  },
  lib: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
  },
  tileWrap: {
    width: '47%',
    flexGrow: 1,
  },
  tile: {
    height: 112,
    borderRadius: 24,
    paddingVertical: 12,
    paddingHorizontal: 16,
    // the number and its word sit in the middle of the left side (owner, 7 Dec)
    justifyContent: 'center',
  },
  // In from the corner, the same 16 as the number's left edge (owner, 7 Dec: "a little away from corner").
  ti: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 2 px up from 13 (owner, 7 Dec: "books and syllabus text looks small").
  tileLabel: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: '#3C3A47',
  },
  // Numbers in Inclusive Sans 600, not the heavy display face (owner, 6 Dec: "too bold and big").
  // The number over its word, bigger (owner, 7 Dec: "make numbers center and bigger").
  tileValue: {
    fontFamily: font.semiBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  lab: {
    marginTop: 26,
    marginBottom: 10,
    marginHorizontal: 2,
  },
});
