import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, NAV_HEIGHT, NavTab, navBottom } from '../BottomNav';
import { GlassScene, GlassTarget } from '../Glass';
import { useHeaderScrim } from '../StatusScrim';
import { ErrorNote } from '../study/ui';
import type { StudyTrack } from '../../state/aboutYou';
import { useAuth } from '../../state/AuthProvider';
import { isMedCourse } from '../../state/mbbs';
import { useNavigation } from '../../state/NavigationProvider';
import { colors, look } from '../../theme';
import { shrinkPhoto } from '../../utils/photoShrink';
import { takeStudyPhoto } from '../../utils/studyPhotos';
import { FirstDayTiles } from './DuoTiles';
import { FirstDayHeader } from './HomeHeaderB';
import { Rise } from './homeMotion';
import { SnapHero } from './UpNextHero';

/**
 * Today on a new student's first day (22 Dec): one thing to do, a page of
 * their notes turned into five questions, and the two photos that fill the
 * app in (timetable, syllabus). No week, no zeros. HomeScreen shows it until
 * they have something of their own (state/firstStart).
 */
export function FirstDayHome({ activeTab, onSelectTab, track }: { activeTab: NavTab; onSelectTab: (tab: NavTab) => void; track: StudyTrack }) {
  const insets = useSafeAreaInsets();
  const scrim = useHeaderScrim(colors.bg);
  const { session, profile } = useAuth();
  // MBBS, BAMS and BHMS have their syllabus ready: they only pick the year.
  const ready = isMedCourse(track);
  const { openSettings, openCalendar, openPack, goToNewQuiz, makeBookQuestions } = useNavigation();
  const today = useMemo(() => new Date(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One photo → five questions on it, made and played in Study.
  async function snap() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const { photo, error: failed } = await takeStudyPhoto();
      if (failed) setError(failed);
      if (!photo) return;
      const data = await shrinkPhoto(photo.base64);
      if (!data) {
        setError('Could not read that photo. Try again.');
        return;
      }
      makeBookQuestions({ label: 'Your notes', material: { from: 1, to: 1, pages: [], scans: [{ page: 1, data }], figures: [] }, count: 5, focus: null });
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassScene style={styles.screen}>
      {/* Behind the scroll: what an iOS pull-down bounce shows above the header. */}
      <View style={styles.backdrop} pointerEvents="none" />
      <GlassTarget>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} {...scrim.scroll}>
          <FirstDayHeader
            topInset={insets.top}
            initials={profile?.initials ?? '··'}
            firstName={(profile?.fullName ?? session?.user.email?.split('@')[0] ?? '').split(' ')[0]}
            today={today}
            onAvatar={openSettings}
            headline={'Start with\none page'}
          />
          <View onLayout={scrim.onEdgeLayout} style={[styles.sheet, { paddingBottom: navBottom(insets.bottom) + NAV_HEIGHT + 24 }]}>
            <Rise>
              <SnapHero busy={busy} onSnap={() => void snap()} onPdf={goToNewQuiz} />
            </Rise>
            {error ? <ErrorNote text={error} style={styles.error} /> : null}
            <Rise delay={60}>
              <FirstDayTiles
                onTimetable={() => openCalendar('timetable')}
                syllabusSub={ready ? 'Pick your year' : 'Photo or PDF'}
                onSyllabus={() => openPack({ name: ready ? 'courseSyllabus' : 'syllabus' })}
              />
            </Rise>
          </View>
        </ScrollView>
      </GlassTarget>
      {scrim.node}
      <BottomNav active={activeTab} onSelect={onSelectTab} />
    </GlassScene>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 320,
    backgroundColor: look.periwinkle,
  },
  content: {
    flexGrow: 1,
  },
  sheet: {
    flexGrow: 1,
    marginTop: -34,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    // The yellow card's drawing pops 20 above it.
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  error: {
    marginTop: 12,
  },
});
