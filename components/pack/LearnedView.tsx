import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { PressScale, Rise } from '../home/homeMotion';
import { clockLabel, dayLabel } from '../../state/studyCall';
import { PackTopic } from '../../state/studyPack';
import { TodaysClass } from '../../state/syllabus';
import { colors, look } from '../../theme';
import { StudyPhoto } from '../../utils/studyPhotos';
import { BottomBar, card, CircleButton, ErrorNote, font, Glyph, Label, PrimaryButton, Spinner, Sparkle } from '../study/ui';
import { Art, art, toneFor } from '../books/bookArt';

/**
 * Board BLearned: "What did you learn today?". Snap notebook pages, and
 * keep (or tap to drop) the next topics of today's classes; "+" types one
 * more. "Make today's pack" sends both on.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  photos: StudyPhoto[];
  onSnap: () => void;
  onRemovePhoto: (index: number) => void;
  /** Today's classes with their next topics; null while loading. */
  classes: TodaysClass[] | null;
  subjectOrder: string[];
  /** "Reading your pages" / "Making your pack" while it runs. */
  making: string | null;
  error: string | null;
  onClose: () => void;
  onMake: (topics: PackTopic[]) => void;
};

/** The most notebook pages `read-study` reads at once. */
export const MAX_NOTEBOOK_PAGES = 6;

type Added = { key: string; title: string; subjectId: string | null };

const ROT = [-3, 2, -1];

export function LearnedView({
  topInset,
  bottomInset,
  photos,
  onSnap,
  onRemovePhoto,
  classes,
  subjectOrder,
  making,
  error,
  onClose,
  onMake,
}: Props) {
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<Added[]>([]);
  const [typingFor, setTypingFor] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  // One row per subject (two classes of one subject share a row).
  const rows = useMemo(() => {
    const out: { subjectId: string; name: string; code: string | null; startsAt: string; topics: TodaysClass['topics'] }[] = [];
    for (const c of classes ?? []) {
      const row = out.find((r) => r.subjectId === c.subjectId);
      if (row) {
        for (const t of c.topics) if (!row.topics.some((x) => x.topicId === t.topicId)) row.topics.push(t);
      } else {
        out.push({ subjectId: c.subjectId, name: c.subjectName, code: c.subjectCode, startsAt: c.startsAt, topics: [...c.topics] });
      }
    }
    return out;
  }, [classes]);

  const picked: PackTopic[] = [
    ...rows.flatMap((r) =>
      r.topics
        .filter((t) => !dropped.has(t.topicId))
        .map((t) => ({ title: t.title, subjectId: r.subjectId, unitId: t.unitId, topicId: t.topicId, from: 'picked' as const }))
    ),
    ...added.filter((a) => !dropped.has(a.key)).map((a) => ({ title: a.title, subjectId: a.subjectId, from: 'picked' as const })),
  ];
  const canMake = (photos.length > 0 || picked.length > 0) && making === null;

  function toggle(key: string) {
    setDropped((d) => {
      const next = new Set(d);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function addTopic(subjectId: string | null) {
    const title = draft.trim();
    setTypingFor(null);
    setDraft('');
    if (!title) return;
    setAdded((a) => [...a, { key: `added-${Date.now()}`, title: title.slice(0, 120), subjectId }]);
  }

  function addRow(subjectId: string | null, rowKey: string, empty = false) {
    return typingFor === rowKey ? (
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={() => addTopic(subjectId)}
        onBlur={() => addTopic(subjectId)}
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
          setTypingFor(rowKey);
        }}
        accessibilityRole="button"
        accessibilityLabel="Add a topic"
        to={0.92}
        style={empty ? s.plusWide : s.plus}
      >
        <Art name="plus" size={16} color={colors.muted} strokeWidth={2.4} />
        {empty ? <Text style={s.plusText}>Add a topic</Text> : null}
      </PressScale>
    );
  }

  return (
    <View style={s.flex}>
      <KeyboardAvoider style={s.flex}>
        <ScrollView
          contentContainerStyle={{ paddingTop: topInset + 20, paddingHorizontal: 20, paddingBottom: bottomInset + 130 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={art.topb}>
            <CircleButton onPress={onClose} label="Close" glyph="close" disabled={making !== null} />
            <Text style={s.date}>{dayLabel()}</Text>
          </View>
          <Text style={[art.title, { marginTop: 12 }]} accessibilityRole="header">
            What did you{'\n'}learn today?
          </Text>

          {error ? <ErrorNote text={error} style={{ marginTop: 16 }} /> : null}

          <Label right={photos.length > 0 ? <Text style={s.labRight}>{photos.length} {photos.length === 1 ? 'page' : 'pages'}</Text> : undefined}>
            From your notebook
          </Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.thumbs}>
            {photos.map((p, i) => (
              <PressScale
                key={p.uri + i}
                onPress={() => onRemovePhoto(i)}
                accessibilityRole="button"
                accessibilityLabel={`Remove page ${i + 1}`}
                style={[s.thumb, { transform: [{ rotate: `${ROT[i % 3]}deg` }] }]}
              >
                <Image source={{ uri: p.uri }} style={s.thumbImg} />
              </PressScale>
            ))}
            {photos.length < MAX_NOTEBOOK_PAGES ? (
              <PressScale onPress={onSnap} accessibilityRole="button" accessibilityLabel="Snap a page" style={s.snap}>
                <Art name="camera" size={24} color={look.butterInk} />
                <Text style={s.snapText}>Snap</Text>
              </PressScale>
            ) : null}
          </ScrollView>

          <Label right={rows.some((r) => r.topics.length > 0) || added.length > 0 ? <Text style={s.labRight}>tap to drop</Text> : undefined}>
            {rows.length > 0 || classes === null ? "From today's classes" : 'Topics'}
          </Label>
          <Rise>
            <View style={[card, s.list]}>
              {classes === null ? (
                <View style={s.loading}>
                  <Spinner light={false} size={24} />
                </View>
              ) : (
                <>
                  {rows.map((r, i) => {
                    const tone = toneFor(r.subjectId, subjectOrder);
                    const extra = added.filter((a) => a.subjectId === r.subjectId);
                    return (
                      <View key={r.subjectId} style={s.row}>
                        {i === 0 ? null : <View style={s.rowLine} />}
                        <View style={s.who}>
                          <Text style={[s.code, { color: tone.ink }]} numberOfLines={1}>
                            {r.name}
                          </Text>
                          <Text style={s.time}>{clockLabel(r.startsAt)}</Text>
                        </View>
                        <View style={s.chips}>
                          {r.topics.map((t) => (
                            <TopicChip
                              key={t.topicId}
                              title={t.title}
                              on={!dropped.has(t.topicId)}
                              tone={tone}
                              onPress={() => toggle(t.topicId)}
                            />
                          ))}
                          {extra.map((a) => (
                            <TopicChip key={a.key} title={a.title} on={!dropped.has(a.key)} tone={tone} onPress={() => toggle(a.key)} />
                          ))}
                          {addRow(r.subjectId, r.subjectId, r.topics.length + extra.length === 0)}
                        </View>
                      </View>
                    );
                  })}
                  {rows.length === 0 ? (
                    <View style={s.row}>
                      <View style={s.chips}>
                        {added.map((a) => (
                          <TopicChip
                            key={a.key}
                            title={a.title}
                            on={!dropped.has(a.key)}
                            tone={{ bg: look.lavender, ink: look.lavenderInk }}
                            onPress={() => toggle(a.key)}
                          />
                        ))}
                        {addRow(null, 'none', added.length === 0)}
                      </View>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          </Rise>
        </ScrollView>
      </KeyboardAvoider>

      <BottomBar bottomInset={bottomInset}>
        <PrimaryButton
          label={making ?? "Make today's pack"}
          onPress={() => onMake(picked)}
          disabled={!canMake && making === null}
          loading={making !== null}
          leading={<Sparkle size={18} color={look.sun} />}
          style={s.flex}
        />
      </BottomBar>
    </View>
  );
}

/** `.a-pk`: on in the subject's colour with a tick; tapped, it greys out. */
function TopicChip({
  title,
  on,
  tone,
  onPress,
}: {
  title: string;
  on: boolean;
  tone: { bg: string; ink: string };
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={title}
      style={({ pressed }) => [s.pk, { backgroundColor: on ? tone.bg : look.field }, pressed && { opacity: 0.7 }]}
    >
      <View style={{ opacity: on ? 1 : 0 }}>
        <Glyph name="check" size={13} color={tone.ink} strokeWidth={3} />
      </View>
      <Text style={[s.pkText, { color: on ? tone.ink : look.soft }]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  date: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  labRight: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  thumbs: { gap: 12, paddingVertical: 4, paddingHorizontal: 2 },
  thumb: {
    width: 76,
    height: 98,
    borderRadius: 14,
    overflow: 'hidden',
    boxShadow: '0 8px 16px rgba(28,22,51,0.12)',
  },
  thumbImg: { width: 76, height: 98 },
  snap: {
    width: 76,
    height: 98,
    borderRadius: 14,
    backgroundColor: look.butter,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  snapText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.butterInk },
  list: { overflow: 'hidden' },
  loading: { paddingVertical: 28, alignItems: 'center' },
  row: {
    gap: 10,
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 16,
  },
  rowLine: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
  },
  who: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  code: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, flexShrink: 1 },
  time: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: look.soft },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pk: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  pkText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, flexShrink: 1 },
  plusWide: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#F4F2F8',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  plusText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.muted },
  plus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F4F2F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicInput: {
    height: 40,
    minWidth: 120,
    borderRadius: 20,
    paddingHorizontal: 14,
    backgroundColor: look.field,
    fontFamily: font.medium,
    fontSize: 14,
    color: colors.ink,
  },
});
