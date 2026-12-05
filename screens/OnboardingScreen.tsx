import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, NavTab } from '../components/BottomNav';
import { GlassScene, GlassTarget } from '../components/Glass';
import { BriefReviewPage } from '../components/BriefReview';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { PressScale } from '../components/home/homeMotion';
import { Decor, Pop, Rise } from '../components/intro/motion';
import { Halo } from '../components/intro/WelcomeScenes';
import { BriefInput } from '../components/start/BriefInput';
import { EmptyTitle, NoProjectArt, QuietRow, StartTiles } from '../components/start/EmptyStart';
import {
  ActionButton,
  BlockLabel,
  BottomFade,
  CircleButton,
  ErrorNote,
  font,
  StartGlyph,
  startType,
} from '../components/start/parts';
import { supabase } from '../lib/supabase';
import { BriefAttachment, commitExtractedProject, ExtractedProjectData, parseBrief } from '../state/briefParsing';
import { useAuth } from '../state/AuthProvider';
import { joinProjectByCode } from '../state/projectQueries';
import { colors, look } from '../theme';
import { captureBriefPhoto } from '../utils/briefCamera';
import { useIncomingInviteCode } from '../utils/inviteLink';
import { pickPdf, PdfFileInput } from '../utils/pdfPicker';

const MIN_LENGTH = 40;
type Mode = 'intro' | 'create' | 'join';
type CreatePhase = 'input' | 'loading' | 'review' | 'committing';
type InviteLookup =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'found'; projectName: string }
  | { status: 'not_found' };

type Props = {
  /** Called after a project is successfully created or joined — the caller re-fetches, which naturally replaces this screen once a project exists. */
  onDone: () => void;
  /** Supplied by NoProjectShell: the intro is the Home tab of the no-project state, so it carries the tab bar like any other tab. Omit both to render it standalone. */
  activeTab?: NavTab;
  onSelectTab?: (tab: NavTab) => void;
  /** Opens straight into create or join — used by the "+" menu, which has no NewProjectScreen to fall back on before a project exists. */
  startMode?: Mode;
  /** Called when one of those forced modes is backed out of, so the shell can drop the request that opened it. */
  onExitMode?: () => void;
};

/**
 * What a signed-in user with zero projects sees — a real empty state, not
 * a demo dressed up as one (signup no longer auto-seeds a project; see
 * migration 0016). Two ways in: read a brief into a brand-new project, or
 * join a teammate's with their invite code. Intro = NEmpty board (as the
 * Home tab, with your name in place of "Projects"), create = NNewProject +
 * NBrief, join = NJoin.
 */
export function OnboardingScreen({ onDone, activeTab, onSelectTab, startMode, onExitMode }: Props) {
  const insets = useSafeAreaInsets();
  const { profile, session, signOut } = useAuth();
  const [mode, setMode] = useState<Mode>('intro');
  const [signOutVisible, setSignOutVisible] = useState(false);
  // Someone already signed in who taps an invite link goes straight to the
  // join step rather than landing on the hero and hunting for the button.
  const incomingCode = useIncomingInviteCode();
  useEffect(() => {
    if (incomingCode) setMode('join');
  }, [incomingCode]);
  useEffect(() => {
    if (startMode) setMode(startMode);
  }, [startMode]);

  function backToIntro() {
    setMode('intro');
    onExitMode?.();
  }
  const initials = profile?.initials ?? '··';
  const firstName = (profile?.fullName ?? session?.user.email?.split('@')[0] ?? '').split(' ')[0];

  if (mode === 'create') {
    return <CreateProjectFlow onBack={backToIntro} onDone={onDone} />;
  }
  if (mode === 'join') {
    return <JoinProjectFlow onBack={backToIntro} onDone={onDone} initialCode={incomingCode ?? undefined} />;
  }

  const hasNav = activeTab !== undefined && onSelectTab !== undefined;

  return (
    <GlassScene style={s.screen}>
      <StatusBar style="dark" />
      <GlassTarget>
        <ScrollView
          contentContainerStyle={[
            s.pad,
            { paddingTop: Math.max(insets.top, 20) + 20, paddingBottom: (hasNav ? 120 : 40) + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Rise>
            <View style={s.introTop}>
              <Text style={[startType.h1, s.flex]} numberOfLines={1} accessibilityRole="header">
                {firstName ? `Hi, ${firstName}` : 'Hi'}
              </Text>
              <PressScale
                onPress={() => setSignOutVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Account, sign out"
                style={s.avatar}
              >
                <Text style={s.avatarText}>{initials}</Text>
              </PressScale>
            </View>
          </Rise>

          <NoProjectArt />
          <Rise delay={60}>
            <EmptyTitle>No project yet</EmptyTitle>
          </Rise>
          <StartTiles onCreate={() => setMode('create')} onJoin={() => setMode('join')} />

          {/* Study needs notes, not a project — StudyScreen never touched
              useProject(), so the practice quiz is open from here too. */}
          {hasNav ? (
            <Rise delay={240} style={s.quiet}>
              <QuietRow
                icon="graduation"
                tileBg={look.butter}
                tileInk={colors.yellowText}
                title="Make a practice quiz"
                sub="No project needed"
                onPress={() => onSelectTab('study')}
              />
            </Rise>
          ) : null}
        </ScrollView>
      </GlassTarget>

      {hasNav ? <BottomFade /> : null}
      {hasNav ? <BottomNav active={activeTab} onSelect={onSelectTab} canInvite={false} /> : null}

      <ConfirmDialog
        visible={signOutVisible}
        title="Sign out"
        message={session?.user.email ? `Signed in as ${session.user.email}` : undefined}
        confirmLabel="Sign out"
        destructive
        onConfirm={() => {
          setSignOutVisible(false);
          void signOut();
        }}
        onCancel={() => setSignOutVisible(false)}
      />
    </GlassScene>
  );
}

/** The "Create project" path: the same read-a-brief boards as NewProjectScreen (NNewProject, NBrief), plus an optional syllabus, landing straight in the new project once built. */
function CreateProjectFlow({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [phase, setPhase] = useState<CreatePhase>('input');
  const [briefText, setBriefText] = useState('');
  const [briefFile, setBriefFile] = useState<BriefAttachment | null>(null);
  const [syllabusFile, setSyllabusFile] = useState<PdfFileInput | null>(null);
  const [extracted, setExtracted] = useState<ExtractedProjectData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = briefText.trim().length >= MIN_LENGTH || briefFile !== null;
  const busy = phase === 'loading' || phase === 'committing';

  async function pickFile(kind: 'brief' | 'syllabus') {
    const { file, error: pickError } = await pickPdf();
    if (pickError) {
      setError(pickError);
      return;
    }
    if (!file) return;
    setError(null);
    if (kind === 'brief') setBriefFile(file);
    else setSyllabusFile(file);
  }

  // The board's Photo tile: the same camera path NewProjectScreen uses.
  async function attachPhoto() {
    const { file, error: captureError } = await captureBriefPhoto();
    if (captureError) {
      setError(captureError);
      return;
    }
    if (!file) return;
    setError(null);
    setBriefFile(file);
  }

  async function readBrief() {
    setPhase('loading');
    setError(null);
    const result = await parseBrief({
      briefText: briefText.trim() || undefined,
      briefFile: briefFile ?? undefined,
      syllabusFile: syllabusFile ?? undefined,
    });
    if (result.error) {
      setError(result.error);
      setPhase('input');
      return;
    }
    setExtracted(result.extracted);
    setPhase('review');
  }

  async function build() {
    if (!extracted) return;
    setPhase('committing');
    const result = await commitExtractedProject(extracted);
    if (result.error) {
      setError(result.error);
      setPhase('review');
      return;
    }
    onDone();
  }

  if ((phase === 'review' || phase === 'committing') && extracted) {
    return (
      <BriefReviewPage
        extracted={extracted}
        today={new Date()}
        error={error}
        committing={phase === 'committing'}
        buildLabel="Create my project →"
        onStartOver={() => {
          setExtracted(null);
          setError(null);
          setPhase('input');
        }}
        onBuildPlan={build}
        onBack={() => {
          if (!busy) onBack();
        }}
      />
    );
  }

  return (
    <BriefInput
      closeIcon="back"
      closeLabel="Back"
      onClose={() => {
        if (!busy) onBack();
      }}
      closeDisabled={busy}
      text={briefText}
      onChangeText={setBriefText}
      file={briefFile}
      onRemoveFile={() => setBriefFile(null)}
      onAttachPdf={() => pickFile('brief')}
      onAttachPhoto={attachPhoto}
      syllabus={{ file: syllabusFile, onAttach: () => pickFile('syllabus'), onRemove: () => setSyllabusFile(null) }}
      error={error}
      loading={phase === 'loading'}
      canSubmit={canSubmit}
      onRead={readBrief}
    />
  );
}

/** Pulls an invite code out of whatever was copied: the share message's link, or the code on its own. */
function codeFromClipboard(text: string): string {
  const link = text.match(/join\/([A-Za-z0-9]+)/);
  if (link) return link[1].toUpperCase();
  const bare = text.replace(/\s+/g, '');
  if (bare.length > 0 && bare.length <= 12) return bare.toUpperCase();
  const word = text.toUpperCase().match(/\b[A-Z0-9]{8}\b/);
  return word ? word[0] : '';
}

/** The "Join a project" path (NJoin) — an invite code, previewed before submitting, then a security-definer RPC join (see migration 0016). */
export function JoinProjectFlow({
  onBack,
  onDone,
  initialCode,
}: {
  onBack: () => void;
  /** Gets the joined project's id when it could be read, so the caller can switch to it. */
  onDone: (projectId: string | null) => void;
  /** Prefilled when the app was opened from an invite link. */
  initialCode?: string;
}) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState(initialCode ?? '');
  const [lookup, setLookup] = useState<InviteLookup>({ status: 'idle' });
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length === 0) {
      setLookup({ status: 'idle' });
      return;
    }
    setLookup({ status: 'checking' });
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await supabase.rpc('lookup_invite_code', { code: trimmed });
        if (cancelled) return;
        const projectName = data?.[0]?.project_name as string | undefined;
        setLookup(projectName ? { status: 'found', projectName } : { status: 'not_found' });
      } catch {
        if (!cancelled) setLookup({ status: 'not_found' });
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code]);

  async function submit() {
    if (code.trim().length === 0 || joining) return;
    setJoining(true);
    setError(null);
    try {
      const { projectId } = await joinProjectByCode(code.trim());
      onDone(projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join that project.');
      setJoining(false);
    }
  }

  async function paste() {
    try {
      const text = await Clipboard.getStringAsync();
      const pasted = codeFromClipboard(text ?? '');
      if (pasted) setCode(pasted);
    } catch {
      // No clipboard access: typing the code still works.
    }
  }

  const found = lookup.status === 'found' ? lookup.projectName : null;

  return (
    <KeyboardAvoider style={s.screen}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[
          s.pad,
          s.joinContent,
          { paddingTop: Math.max(insets.top, 20) + 20, paddingBottom: insets.bottom + 26 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.topBar}>
          <CircleButton icon="back" label="Back" onPress={() => !joining && onBack()} disabled={joining} />
        </View>

        <Rise>
          <Text style={[startType.h1, s.joinTitle]} accessibilityRole="header">
            Join a project
          </Text>
        </Rise>

        <Rise delay={80}>
          <Pressable onPress={() => inputRef.current?.focus()} accessible={false} style={s.codeRow}>
            <CodeBoxes code={code} focused={focused} />
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <TextInput
                ref={inputRef}
                value={code}
                onChangeText={setCode}
                autoCapitalize="characters"
                autoCorrect={false}
                autoFocus={!initialCode}
                editable={!joining}
                caretHidden
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                accessibilityLabel="Invite code"
                style={s.hiddenInput}
              />
            </View>
          </Pressable>
          {lookup.status === 'not_found' ? (
            <Text style={s.notFound} accessibilityLiveRegion="polite">
              No project uses that code — check it and try again.
            </Text>
          ) : null}

          <PressScale
            onPress={paste}
            disabled={joining}
            accessibilityRole="button"
            containerStyle={s.pasteWrap}
            style={s.paste}
          >
            <StartGlyph name="copy" size={16} strokeWidth={2} color={colors.purple} />
            <Text style={s.pasteText}>Paste the code</Text>
          </PressScale>
        </Rise>

        {found ? (
          <View>
            <BlockLabel style={s.foundLabel}>Is this it?</BlockLabel>
            <Pop key={found} style={s.foundCard}>
              <View style={s.foundInner}>
                <Decor style={StyleSheet.absoluteFill}>
                  <Halo size={180} inner={54} opacities={[0.08, 0.08]} style={{ right: -70, top: -70 }} />
                </Decor>
                <Text style={s.foundEyebrow}>You'll join</Text>
                <Text style={s.foundName} numberOfLines={2}>
                  {found}
                </Text>
              </View>
            </Pop>
          </View>
        ) : null}

        {error ? <ErrorNote style={s.joinError}>{error}</ErrorNote> : null}

        <View style={s.spacer} />

        <Rise delay={160} room>
          <ActionButton
            label={joining ? 'Joining…' : found ? `Join ${found}` : 'Join project'}
            onPress={submit}
            disabled={code.trim().length === 0}
            loading={joining}
            trailing={<StartGlyph name="arrow" size={20} strokeWidth={2.4} color="#FFFFFF" />}
          />
        </Rise>
      </ScrollView>
    </KeyboardAvoider>
  );
}

/** Eight 58-high boxes in two fours, the next one to fill ringed in purple while typing. */
function CodeBoxes({ code, focused }: { code: string; focused: boolean }) {
  const chars = code.toUpperCase().split('');
  const count = Math.max(8, chars.length);
  const active = Math.min(chars.length, count - 1);
  return (
    <View style={s.boxes} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => i).flatMap((i) => {
        const box = (
          <View key={i} style={[s.box, focused && i === active ? s.boxActive : null]}>
            <Text style={s.boxText}>{chars[i] ?? ''}</Text>
          </View>
        );
        // Two fours: a 6 gap between them on top of the row's 5.
        return count === 8 && i === 4 ? [<View key="gap" style={s.boxGap} />, box] : [box];
      })}
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: {
    flex: 1,
  },
  // .a-pad: 20 in from the sides.
  pad: {
    paddingHorizontal: 20,
  },
  introTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.purple,
  },
  quiet: {
    marginTop: 12,
  },
  // NJoin: the button sits at the foot of the page, 26 up, and rides the keyboard.
  joinContent: {
    flexGrow: 1,
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  joinTitle: {
    marginTop: 12,
  },
  codeRow: {
    marginTop: 22,
  },
  boxes: {
    flexDirection: 'row',
    gap: 5,
  },
  boxGap: {
    width: 6,
  },
  box: {
    flex: 1,
    height: 58,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: {
    boxShadow: '0 0 0 2px #6C4CE8',
  },
  boxText: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    color: colors.ink,
  },
  hiddenInput: {
    flex: 1,
    opacity: 0,
    color: 'transparent',
    fontSize: 16,
  },
  notFound: {
    marginTop: 10,
    marginHorizontal: 2,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.redText,
    textAlign: 'center',
  },
  pasteWrap: {
    alignSelf: 'center',
    marginTop: 12,
  },
  paste: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: colors.purpleSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pasteText: {
    fontFamily: font.semiBold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.purple,
  },
  foundLabel: {
    marginTop: 26,
  },
  // .n-hero as a card: periwinkle, 26 round, 18 inside.
  foundCard: {
    borderRadius: 26,
    backgroundColor: look.periwinkle,
    boxShadow: '0 14px 26px rgba(116,121,238,0.26)',
  },
  foundInner: {
    borderRadius: 26,
    padding: 18,
    overflow: 'hidden',
  },
  foundEyebrow: {
    fontFamily: font.semiBold,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.85)',
  },
  foundName: {
    marginTop: 2,
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: '#FFFFFF',
  },
  joinError: {
    marginTop: 16,
  },
  spacer: {
    flex: 1,
    minHeight: 24,
  },
});
