import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LookSheet } from '../projects/LookSheet';
import { classArt, Glyph, UndoToast } from '../calendar/parts';
import { font, PrimaryButton, SoftButton } from '../study/ui';
import { SnapPromptSheet, SnapSheetPrompt } from './SnapPromptHost';
import { AttendanceStatus, markClass } from '../../state/attendance';
import { ymd } from '../../state/calendar';
import { AfterClassAsk, classRunBody } from '../../state/learnReminder';
import { useNavigation } from '../../state/NavigationProvider';
import { colors, look } from '../../theme';

/**
 * After a class (boards PlanAsk, PlanAskYes): the answer to "Were you
 * there?" marks every class the question covers (attendance_records). Yes
 * then asks for the notes: "Snap your Anatomy notes", notes or textbook
 * pages, and Snap notes opens the snap screen (up to 6 pages). No and
 * Cancelled leave a toast with Undo. A tap on the notification itself (not
 * a button) asks the same question here, in the app.
 */

type Toast = { text: string; undo?: () => void };

export function useAfterClass() {
  const { openPack } = useNavigation();
  const [ask, setAsk] = useState<AfterClassAsk | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notes, setNotes] = useState<AfterClassAsk | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const answer = useCallback(async (q: AfterClassAsk, status: AttendanceStatus) => {
    const marks = q.classes.map((c) => ({ subjectId: c.subjectId, slotId: c.slotId, classOn: q.on, startsAt: c.startsAt }));
    setSaving(true);
    const results = await Promise.all(marks.map((m) => markClass(m, status)));
    setSaving(false);
    const failed = results.find((r) => r.error);
    if (failed) {
      // The question stays (or comes up) with the reason, so the answer isn't lost.
      setAskError(failed.error);
      setAsk(q);
      return;
    }
    setAsk(null);
    setAskError(null);
    if (status === 'present') {
      setNotes(q);
      return;
    }
    setToast({
      text: `${shortNames(q.names)} · ${status === 'absent' ? 'missed' : 'cancelled'}`,
      undo: () => {
        setToast(null);
        void Promise.all(marks.map((m) => markClass(m, null)));
      },
    });
  }, []);

  const showAsk = useCallback((q: AfterClassAsk) => {
    setAskError(null);
    setAsk(q);
  }, []);

  const ui = (
    <>
      <AfterClassAskSheet
        ask={ask}
        error={askError}
        saving={saving}
        onAnswer={(status) => {
          if (ask && !saving) void answer(ask, status);
        }}
        onClose={() => setAsk(null)}
      />
      <SnapPromptSheet
        prompt={notes ? notesPrompt(notes) : null}
        onLater={() => setNotes(null)}
        onSnap={() => {
          setNotes(null);
          openPack({ name: 'learned' });
        }}
      />
      <AfterClassToast toast={toast} onHide={() => setToast(null)} />
    </>
  );

  return { answer, showAsk, ui };
}

/** "Anatomy" · "Anatomy and Physiology" · "Anatomy and 2 more" */
function shortNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'Class';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${names.length - 1} more`;
}

/** Board PlanAskYes: one class by name; a run of classes names them under the title. */
function notesPrompt(q: AfterClassAsk): SnapSheetPrompt {
  const one = q.names.length === 1;
  return {
    names: q.names,
    marked: 'Marked present',
    title: one ? `Snap your ${q.names[0]} notes` : 'Snap your notes',
    sub: one ? 'Notes or textbook pages' : `${shortNames(q.names)} · notes or textbook pages`,
  };
}

const MARKS: { status: AttendanceStatus; label: string }[] = [
  { status: 'present', label: 'Yes' },
  { status: 'absent', label: 'No' },
  { status: 'cancelled', label: 'Cancelled' },
];

/** The question in the app (a tap on the notification's body): the class, "Were you there?", Yes / No / Cancelled. */
export function AfterClassAskSheet({
  ask,
  error,
  saving,
  onAnswer,
  onClose,
}: {
  ask: AfterClassAsk | null;
  error: string | null;
  saving: boolean;
  onAnswer: (status: AttendanceStatus) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  // Kept through the sheet's exit, so its words don't vanish while it slides away.
  const [shown, setShown] = useState<AfterClassAsk | null>(ask);
  useEffect(() => {
    if (ask) setShown(ask);
  }, [ask]);
  const title = shown ? classRunBody(shown.names) : '';
  const glyph = classArt(shown?.names[0] ?? '');

  return (
    <LookSheet visible={!!ask} onClose={onClose} accessibilityLabel={`${title}. Were you there?`}>
      <View style={[s.body, { paddingBottom: insets.bottom + 24 }]}>
        <View style={s.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Glyph name={glyph} size={40} color={look.navy} strokeWidth={1.8} />
        </View>
        <Text style={s.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={s.q}>Were you there?</Text>
        {error ? (
          <Text style={s.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <View style={s.actions} accessibilityRole="radiogroup">
          {MARKS.map((m) =>
            m.status === 'present' ? (
              <PrimaryButton key={m.status} label={m.label} onPress={() => onAnswer(m.status)} loading={saving} style={s.flex} />
            ) : (
              // "Cancelled" keeps its own width (never cut to "Cancel…"); Yes and No share the rest.
              <SoftButton
                key={m.status}
                label={m.label}
                onPress={() => onAnswer(m.status)}
                disabled={saving}
                style={m.status === 'cancelled' ? s.natural : s.flex}
              />
            )
          )}
        </View>
      </View>
    </LookSheet>
  );
}

/**
 * The web preview (dev/PreviewGate.tsx `?afterClass=ask|yes|no|cancelled`):
 * Anatomy at 8:00 today, the question asked in the app or answered from the
 * notification. Marks go to the preview's stand-in (calendarFixtures).
 */
export function AfterClassPreview({ mode }: { mode: string }) {
  const after = useAfterClass();
  const afterRef = useRef(after);
  afterRef.current = after;
  useEffect(() => {
    const q: AfterClassAsk = {
      on: ymd(new Date()),
      names: ['Anatomy'],
      classes: [{ name: 'Anatomy', subjectId: 'preview-anatomy', slotId: 'preview-anatomy-0800', startsAt: '08:00:00' }],
    };
    const t = setTimeout(() => {
      if (mode === 'ask') afterRef.current.showAsk(q);
      else void afterRef.current.answer(q, mode === 'no' ? 'absent' : mode === 'cancelled' ? 'cancelled' : 'present');
    }, 1500);
    return () => clearTimeout(t);
  }, [mode]);
  return after.ui;
}

function AfterClassToast({ toast, onHide }: { toast: Toast | null; onHide: () => void }) {
  const insets = useSafeAreaInsets();
  // Above the tab bar.
  return <UndoToast text={toast?.text ?? null} onUndo={toast?.undo} onHide={onHide} bottom={insets.bottom + 104} />;
}

const s = StyleSheet.create({
  flex: {
    flex: 1,
  },
  natural: {
    flexShrink: 0,
  },
  body: {
    paddingTop: 8,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  art: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: '#FFF6DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 20,
    textAlign: 'center',
    fontFamily: font.semiBold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.ink,
  },
  q: {
    marginTop: 6,
    textAlign: 'center',
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  error: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.redText,
  },
  actions: {
    marginTop: 24,
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 10,
  },
});
