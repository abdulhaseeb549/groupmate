import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoadingScreen } from '../components/LoadingScreen';
import { GoogleMark } from '../components/GoogleMark';
import { PressScale } from '../components/home/homeMotion';
import { AboutStep } from '../components/setup/MbbsSetup';
import { QuizPlayer } from '../components/study/QuizPlayer';
import { QuizResult } from '../components/study/QuizResult';
import { ErrorNote, font, PrimaryButton } from '../components/study/ui';
import { starterSet } from '../data/starterQuestions';
import { isGoogleSignInEnabled } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import { loadStart, saveStart, Start, startScore } from '../state/firstStart';
import { saveWelcomeSeen } from '../state/welcomeSeen';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors, look } from '../theme';
import { AuthScreen } from './AuthScreen';
import { WelcomeScreen } from './WelcomeScreen';

/**
 * A new student's first two minutes (22 Dec): the welcome page, their course,
 * five questions on it, the score, and then the account to keep it in. What
 * they did waits on this phone (state/firstStart) and goes into the account
 * when it signs in. Closing the questions or the score goes to the account
 * page; Android back goes back a page.
 */

export type StartPage = 'welcome' | 'course' | 'questions' | 'score' | 'account';

export function StartScreen({ preview }: { /** The web preview only (dev/firstStartFixtures). */ preview?: { page?: StartPage; google?: boolean } }) {
  const insets = useSafeAreaInsets();
  const { signInWithGoogle } = useAuth();
  const [page, setPage] = useState<StartPage | 'loading'>('loading');
  const [start, setStart] = useState<Start | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [authMode, setAuthMode] = useState<'signUp' | 'signIn'>('signUp');
  const [google, setGoogle] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // When the question on screen came up.
  const shownAt = useRef(0);

  useEffect(() => {
    let alive = true;
    void loadStart().then((saved) => {
      if (!alive) return;
      const scored = !!saved && saved.answers.length > 0;
      // The app was closed on the score page: back to it.
      if (scored) setStart(saved);
      setPage(preview?.page ?? (scored ? 'score' : 'welcome'));
    });
    void isGoogleSignInEnabled().then((on) => {
      if (alive) setGoogle(on || preview?.google === true);
    });
    return () => {
      alive = false;
    };
    // Once, as the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toAccount(mode: 'signUp' | 'signIn') {
    setAuthMode(mode);
    // From here on this phone opens on the account page, not the welcome.
    void saveWelcomeSeen();
    setPage('account');
  }

  function toQuestions(next: Start) {
    setStart(next);
    void saveStart(next);
    setIndex(0);
    setSelected(null);
    shownAt.current = Date.now();
    setPage('questions');
  }

  const finished = !!start && start.answers.length > 0 && page !== 'questions';
  function back() {
    if (page === 'account') setPage(finished ? 'score' : 'welcome');
    else setPage(page === 'questions' ? 'course' : 'welcome');
  }
  // The course page has its own (AboutStep's onSkip). On the welcome and the score, back leaves the app.
  useHardwareBackHandler(back, page === 'questions' || page === 'account');

  if (page === 'loading') return <LoadingScreen />;
  if (page === 'account') return <AuthScreen initialMode={authMode} />;
  if (page === 'course') {
    return (
      <AboutStep
        initial={start ? { track: start.track, className: null, mbbsYear: null } : null}
        stepsFor={() => 0}
        courseOnly
        onSkip={back}
        onNext={({ track }) => {
          if (track) toQuestions({ track, answers: [], at: new Date().toISOString() });
        }}
      />
    );
  }
  if (page === 'welcome' || !start) {
    return <WelcomeScreen onStart={() => setPage('course')} onSignIn={() => toAccount('signIn')} />;
  }

  const set = starterSet(start.track);
  if (page === 'questions') {
    return (
      <QuizPlayer
        topInset={insets.top}
        bottomInset={insets.bottom}
        quiz={{ title: set.subject, questions: set.questions }}
        index={index}
        selected={selected}
        variant="pack"
        onAnswer={(chosen) => {
          setSelected(chosen);
          setStart({ ...start, answers: [...start.answers, { chosen, seconds: Math.round((Date.now() - shownAt.current) / 1000) }] });
        }}
        onNext={() => {
          if (index + 1 < set.questions.length) {
            setIndex(index + 1);
            setSelected(null);
            shownAt.current = Date.now();
            return;
          }
          void saveStart(start);
          setPage('score');
        }}
        onExit={() => {
          // Half a round has no score: only the course is kept.
          setStart({ ...start, answers: [] });
          toAccount('signUp');
        }}
      />
    );
  }

  const { score, total, bestStreak, durationMs } = startScore(start);
  const useEmail = () => toAccount('signUp');
  return (
    <QuizResult
      topInset={insets.top}
      bottomInset={insets.bottom}
      title={set.subject}
      total={total}
      score={score}
      bestStreak={bestStreak}
      timedOut={false}
      durationMs={durationMs}
      quizId={null}
      onDone={useEmail}
      noBar
    >
      <Text style={s.title} accessibilityRole="header">
        Save your score
      </Text>
      {error ? <ErrorNote text={error} style={s.error} /> : null}
      {google ? (
        <View style={s.ways}>
          <PressScale
            onPress={async () => {
              if (googleBusy) return;
              setGoogleBusy(true);
              setError(null);
              const out = await signInWithGoogle();
              setGoogleBusy(false);
              if (out.error) setError(out.error);
              else void saveWelcomeSeen();
            }}
            disabled={googleBusy}
            accessibilityRole="button"
            accessibilityState={{ busy: googleBusy, disabled: googleBusy }}
            style={[s.way, s.google, googleBusy && s.busy]}
          >
            <GoogleMark size={20} />
            <Text style={s.googleText}>Continue with Google</Text>
          </PressScale>
          <PressScale onPress={useEmail} accessibilityRole="button" style={[s.way, s.email]}>
            <Text style={s.emailText}>Use email</Text>
          </PressScale>
        </View>
      ) : (
        <PrimaryButton label="Use email" onPress={useEmail} />
      )}
    </QuizResult>
  );
}

const s = StyleSheet.create({
  title: {
    marginTop: 12,
    marginHorizontal: 2,
    marginBottom: 20,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  error: { marginBottom: 12 },
  ways: { gap: 12 },
  way: {
    height: 56,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  google: {
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1px rgba(17,17,17,0.07), 0 6px 16px rgba(28,22,51,0.05)',
  },
  busy: { opacity: 0.6 },
  googleText: { fontFamily: font.medium, fontSize: 15.5, lineHeight: 21, color: colors.ink },
  email: { backgroundColor: look.lavender },
  emailText: { fontFamily: font.medium, fontSize: 15.5, lineHeight: 21, color: colors.purple },
});
