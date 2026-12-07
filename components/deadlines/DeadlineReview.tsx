import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GradientButton } from '../GradientButton';
import { PressScale, Rise } from '../home/homeMotion';
import { Glyph, Sparkle } from '../settings/glyphs';
import { CircleButton, font, grey, PageTitle, TopBar } from '../settings/parts';
import { DeadlineEditSheet } from './DeadlineEditSheet';
import {
  blankDraft,
  DeadlineKind,
  DeadlineSource,
  DraftDeadline,
  explainDue,
  formatDue,
  fromYmd,
  KIND_LABEL,
  useDeadlines,
} from '../../state/deadlines';
import { colors, look } from '../../theme';
import { StatusScrim } from '../StatusScrim';

type Props = {
  drafts: DraftDeadline[];
  onChange: (drafts: DraftDeadline[]) => void;
  source: DeadlineSource;
  sourceText: string | null;
  onBack: () => void;
  onSaved: () => void;
};

// Board NReviewDeadlines / NClass: the message bubble and its marked words.
const BUBBLE = '#E3F5E1';
const BUBBLE_INK = '#1F3B22';

/** The date tile's colour says what kind of thing it is (boards NReviewDeadlines, NClass). */
const KIND_TILE: Record<DeadlineKind, { bg: string; fg: string }> = {
  assignment: { bg: look.mintPale, fg: look.mintInk },
  test: { bg: colors.redSoft, fg: colors.redText },
  viva: { bg: look.lavender, fg: look.lavenderInk },
  lab: { bg: look.butter, fg: look.butterInk },
  presentation: { bg: look.blush, fg: look.blushInk },
  other: { bg: look.field, fg: colors.muted },
};

const SOURCE_LABEL: Record<DeadlineSource, string> = {
  pasted: 'From a message',
  shared: 'From WhatsApp',
  photo: 'From a photo',
  typed: 'Typed in',
};

const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * Board NReviewDeadlines: what the AI found, each one a card with its date
 * tile and a pencil, nothing saved until "Save". The original message sits
 * on top with the words each date came from marked, so a wrong date is
 * easy to catch. Lives inside AddDeadlineFlow's page.
 */
export function DeadlineReview({ drafts, onChange, source, sourceText, onBack, onSaved }: Props) {
  const insets = useSafeAreaInsets();
  const { save } = useDeadlines();
  const today = useMemo(() => new Date(), []);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const found = drafts.filter((d) => d.quote !== null || d.title).length;
  const missingDay = drafts.some((d) => !d.dueOn);
  const missingTitle = drafts.some((d) => !d.title.trim());
  const count = drafts.length;

  function update(key: string, patch: Partial<DraftDeadline>) {
    onChange(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  }

  async function handleSave() {
    if (count === 0 || missingDay || missingTitle) return;
    setSaving(true);
    setError(null);
    const { error: err } = await save(drafts, source, sourceText);
    setSaving(false);
    if (err) setError(err);
    else onSaved();
  }

  const nothingFound = found === 0 && count <= 1 && !drafts[0]?.title;
  const heading = nothingFound ? 'No dates found' : `Found ${count}\ndeadline${count === 1 ? '' : 's'}`;

  const saveLabel = missingTitle
    ? 'Give each one a name'
    : missingDay
      ? 'Pick a day for each'
      : `Save ${count} deadline${count === 1 ? '' : 's'}`;

  const editingDraft = drafts.find((d) => d.key === editing) ?? null;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: 130 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <TopBar
          onBack={onBack}
          center={
            <View style={styles.from}>
              <Sparkle size={16} color={look.sun} />
              <Text style={styles.fromText}>{SOURCE_LABEL[source]}</Text>
            </View>
          }
        />

        <Rise>
          <PageTitle style={styles.titleGap}>{heading}</PageTitle>

          {sourceText ? (
            <View style={styles.bubble}>
              <Text style={styles.bubbleText}>
                <Marked text={sourceText} drafts={drafts} />
              </Text>
            </View>
          ) : null}

          <View style={styles.cards}>
            {drafts.map((d) => (
              <Card key={d.key} draft={d} today={today} onEdit={() => setEditing(d.key)} />
            ))}
          </View>

          <PressScale
            onPress={() => {
              const d = blankDraft();
              onChange([...drafts, d]);
              setEditing(d.key);
            }}
            accessibilityRole="button"
            containerStyle={styles.linkWrap}
            style={styles.link}
          >
            <Glyph name="plus" size={16} color={colors.purple} strokeWidth={2.4} />
            <Text style={styles.linkText}>{count === 0 ? 'Add a deadline' : 'Add one it missed'}</Text>
          </PressScale>

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Rise>
      </ScrollView>
      <StatusScrim />

      {/* .a-fade under .a-bottom: the list fades out behind the button. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250,249,247,0)', colors.bg, colors.bg]}
        locations={[0, 0.7, 1]}
        style={[styles.fade, { height: 120 + insets.bottom }]}
      />
      <View style={[styles.bottom, { bottom: 26 + insets.bottom }]}>
        <GradientButton
          label={saving ? 'Saving…' : saveLabel}
          onPress={handleSave}
          loading={saving}
          disabled={saving || count === 0 || missingDay || missingTitle}
        />
      </View>

      <DeadlineEditSheet
        draft={editingDraft}
        today={today}
        onChange={(patch) => editingDraft && update(editingDraft.key, patch)}
        onRemove={() => {
          if (!editingDraft) return;
          onChange(drafts.filter((x) => x.key !== editingDraft.key));
          setEditing(null);
        }}
        onClose={() => setEditing(null)}
      />
    </View>
  );
}

function Card({ draft: d, today, onEdit }: { draft: DraftDeadline; today: Date; onEdit: () => void }) {
  const tone = KIND_TILE[d.kind];
  const date = d.dueOn ? fromYmd(d.dueOn) : null;
  const meta = [d.dueOn ? formatDue(d.dueOn, d.dueTime, today) : 'Pick a day', d.course ?? KIND_LABEL[d.kind]].join(' · ');
  const title = d.title.trim();

  return (
    <Pressable
      onPress={onEdit}
      accessibilityRole="button"
      accessibilityLabel={`${title || 'No name yet'}, ${meta}. Edit`}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardRow}>
        <View style={[styles.dateTile, date ? { backgroundColor: tone.bg } : styles.dateTileEmpty]}>
          <Text style={[styles.dateDay, { color: date ? tone.fg : look.lavenderInk }]}>{date ? WEEK[date.getDay()] : 'DAY'}</Text>
          <Text style={[styles.dateNum, { color: date ? tone.fg : look.lavenderInk }]}>{date ? date.getDate() : '?'}</Text>
        </View>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, !title && styles.cardTitleEmpty]} numberOfLines={2}>
            {title || 'Add a name'}
          </Text>
          <Text style={styles.cardMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <CircleButton glyph="pencil" label={`Edit ${title || 'this deadline'}`} onPress={onEdit} tone="grey" />
      </View>
      {d.quote && d.dueOn && needsExplaining(d.quote, d.dueOn) ? (
        <View style={styles.hint}>
          <Sparkle size={13} color={look.periwinkle} />
          <Text style={styles.hintText} numberOfLines={2}>
            “{d.quote}” = {explainDue(d.dueOn, d.dueTime, today)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const WEEKDAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/**
 * "kal 5 baje" needs the plain-words line; "Monday 10am" already says its
 * day, and the tile shows the date (board NReviewDeadlines).
 */
function needsExplaining(quote: string, dueOn: string): boolean {
  const [y, m, d] = dueOn.split('-').map(Number);
  const day = WEEKDAY_NAMES[new Date(y, m - 1, d).getDay()];
  return !quote.toLowerCase().includes(day);
}

// A hair space each side stands in for the board's 4px padding (nested Text has none).
const HAIR = '\u200A';

/** The message with each quoted date phrase marked in sun yellow, as drawn. */
function Marked({ text, drafts }: { text: string; drafts: DraftDeadline[] }) {
  const marks = drafts
    .filter((d) => d.quote)
    .map((d) => ({ at: text.toLowerCase().indexOf(d.quote!.toLowerCase()), len: d.quote!.length }))
    .filter((m) => m.at >= 0)
    .sort((a, b) => a.at - b.at);

  const parts: { s: string; mark?: boolean }[] = [];
  let i = 0;
  for (const m of marks) {
    if (m.at < i) continue; // overlapping quote: keep the first
    if (m.at > i) parts.push({ s: text.slice(i, m.at) });
    parts.push({ s: text.slice(m.at, m.at + m.len), mark: true });
    i = m.at + m.len;
  }
  if (i < text.length) parts.push({ s: text.slice(i) });

  return (
    <>
      {parts.map((p, k) =>
        p.mark ? (
          <Text key={k} style={styles.mark}>
            {HAIR + p.s + HAIR}
          </Text>
        ) : (
          <Text key={k}>{p.s}</Text>
        )
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: 20,
  },
  from: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fromText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  titleGap: {
    marginTop: 12,
  },
  // A chat bubble: 6 22 22 22, WhatsApp-pale green.
  bubble: {
    marginTop: 16,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    backgroundColor: BUBBLE,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  bubbleText: {
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 22,
    color: BUBBLE_INK,
  },
  mark: {
    backgroundColor: look.sun,
    fontFamily: font.medium,
    color: look.navy,
  },
  cards: {
    marginTop: 16,
    gap: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 12,
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  cardPressed: {
    backgroundColor: '#FCFBFE',
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // .a-dtile at 48: weekday 9.5/700, day Cabinet 800 16.
  dateTile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTileEmpty: {
    backgroundColor: look.lavender,
  },
  dateDay: {
    fontFamily: font.medium,
    fontSize: 9.5,
    lineHeight: 11,
    letterSpacing: 0.3,
  },
  dateNum: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 18,
    marginTop: 2,
  },
  cardText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  cardTitle: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  cardTitleEmpty: {
    color: look.soft,
  },
  cardMeta: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  hint: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: grey.hint,
  },
  hintText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  linkWrap: {
    alignSelf: 'center',
    marginTop: 12,
  },
  link: {
    height: 44,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  linkText: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.purple,
  },
  error: {
    marginTop: 8,
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.redText,
    textAlign: 'center',
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
});
