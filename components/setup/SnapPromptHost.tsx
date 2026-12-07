import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LookSheet } from '../projects/LookSheet';
import { LineIcon, NotePage } from '../home/homeArt';
import { font, PrimaryButton, SoftButton } from '../study/ui';
import { useAuth } from '../../state/AuthProvider';
import { useNavigation } from '../../state/NavigationProvider';
import { useSplashHeld } from '../../state/splash';
import { useFocusRun } from '../../state/focus';
import { useTimerSession } from '../../state/focusTimer';
import { useShownAlarm } from '../../state/studyAlarm';
import { markSnapPrompted, SnapPrompt, snapPromptDue } from '../../state/snapPrompt';
import { colors, look } from '../../theme';

/**
 * "Snap today's notes" when the app opens (state/snapPrompt.ts says when):
 * a small sheet over whatever is on screen, once a day until today's pack is
 * made. Snap notes opens the snap page, as the reminder's tap does. Waits for
 * the loading screen to go, and never comes over the snap page itself, focus
 * mode, the focus timer or a ringing study alarm. Mounted next to
 * LearnReminderHost in App.tsx.
 */

/** After the loading screen has gone, so the sheet doesn't rise under it. */
const SETTLE_MS = 1500;

export function SnapPromptHost() {
  const { session } = useAuth();
  const { openPack, packRoute } = useNavigation();
  const userId = session?.user.id ?? null;
  const splash = useSplashHeld();
  const busy = !!useFocusRun() || !!useTimerSession() || !!useShownAlarm();
  const [prompt, setPrompt] = useState<SnapPrompt | null>(null);

  // Read when the answer comes back: a tap on the reminder may have opened the snap page meanwhile.
  const blocked = useRef(false);
  blocked.current = splash || busy || packRoute !== null;
  const checking = useRef(false);

  const check = useCallback(async () => {
    if (!userId || checking.current || blocked.current) return;
    checking.current = true;
    try {
      const due = await snapPromptDue(userId);
      if (!due || blocked.current) return;
      await markSnapPrompted(userId);
      setPrompt(due);
    } catch {
      // A prompt that couldn't be worked out is simply not shown.
    } finally {
      checking.current = false;
    }
  }, [userId]);

  // On opening, once the loading screen is gone; and on coming back to the app.
  useEffect(() => {
    if (!userId || splash) return;
    const t = setTimeout(() => void check(), SETTLE_MS);
    return () => clearTimeout(t);
  }, [userId, splash, check]);
  useEffect(() => {
    if (!userId) return;
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => app.remove();
  }, [userId, check]);

  return (
    <SnapPromptSheet
      prompt={prompt}
      onLater={() => setPrompt(null)}
      onSnap={() => {
        setPrompt(null);
        openPack({ name: 'learned' });
      }}
    />
  );
}

/**
 * The sheet itself: the notebook page and camera (Today's pack tile), the
 * classes over today, Later / Snap notes. After "Were you there?" → Yes
 * (board PlanAskYes) the prompt carries its own words: a "Marked present"
 * chip, "Snap your Anatomy notes" and "Notes or textbook pages".
 */
export type SnapSheetPrompt = SnapPrompt & { title?: string; sub?: string; marked?: string };

export function SnapPromptSheet({ prompt, onLater, onSnap }: { prompt: SnapSheetPrompt | null; onLater: () => void; onSnap: () => void }) {
  const insets = useSafeAreaInsets();
  // Kept through the sheet's exit, so its words don't vanish while it slides away.
  const [shown, setShown] = useState<SnapSheetPrompt | null>(prompt);
  useEffect(() => {
    if (prompt) setShown(prompt);
  }, [prompt]);
  const names = shown?.names ?? [];
  const title = shown?.title ?? "Snap today's notes";
  const sub = shown?.sub ?? (names.length > 0 ? names.join('  ·  ') : null);

  return (
    <LookSheet visible={!!prompt} onClose={onLater} accessibilityLabel={title}>
      <View style={[s.body, { paddingBottom: insets.bottom + 24 }]}>
        <View style={s.art} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={s.page}>
            <NotePage />
            <View style={s.cam}>
              <LineIcon name="camera" size={17} color={look.navy} strokeWidth={2.2} />
            </View>
          </View>
        </View>
        {shown?.marked ? (
          <View style={s.marked}>
            <LineIcon name="tick" size={14} color={look.mintInk} strokeWidth={2.6} />
            <Text style={s.markedText}>{shown.marked}</Text>
          </View>
        ) : null}
        <Text style={[s.title, shown?.marked ? s.titleAfterChip : null]} accessibilityRole="header">
          {title}
        </Text>
        {sub ? (
          <Text style={s.names} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
        <View style={s.actions}>
          <SoftButton label="Later" onPress={onLater} />
          <PrimaryButton label="Snap notes" onPress={onSnap} style={s.flex} />
        </View>
      </View>
    </LookSheet>
  );
}

const s = StyleSheet.create({
  flex: {
    flex: 1,
  },
  body: {
    paddingTop: 8,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  art: {
    width: 128,
    height: 128,
    borderRadius: 32,
    backgroundColor: '#FFF6DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  page: {
    borderRadius: 6,
    transform: [{ rotate: '-7deg' }],
    boxShadow: '0 12px 20px rgba(154,100,0,0.2)',
  },
  cam: {
    position: 'absolute',
    right: -16,
    bottom: -10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 0 3px #FFF6DA, 0 6px 12px rgba(154,100,0,0.25)',
    transform: [{ rotate: '7deg' }],
  },
  title: {
    marginTop: 20,
    textAlign: 'center',
    fontFamily: font.semiBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.ink,
  },
  titleAfterChip: {
    marginTop: 12,
  },
  marked: {
    marginTop: 20,
    height: 30,
    paddingLeft: 9,
    paddingRight: 12,
    borderRadius: 15,
    backgroundColor: look.mintPale,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  markedText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: look.mintInk,
  },
  names: {
    marginTop: 6,
    textAlign: 'center',
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  actions: {
    marginTop: 24,
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 10,
  },
});
