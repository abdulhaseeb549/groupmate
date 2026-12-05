import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Rise } from '../home/homeMotion';
import { PackNote } from '../../state/studyPack';
import { colors } from '../../theme';
import { BottomBar, CircleButton, font, Glyph, PrimaryButton, SoftButton } from '../study/ui';
import { Art, NotebookPage } from '../books/bookArt';

/**
 * Board FNotes: the pack's short notes as a stack of butter cards, one at a
 * time. "Got it" puts a card away, "Again later" sends it to the back.
 * (The board's Listen button waits for a speech library.)
 */

type Props = {
  topInset: number;
  bottomInset: number;
  notes: PackNote[];
  onClose: () => void;
  /** Every card put away. */
  onDone: () => void;
};

const INK = '#3A2C00';
const GOLD = '#E0A400';
const CHIP_INK = '#6B5000';

export function PackNotes({ topInset, bottomInset, notes, onClose, onDone }: Props) {
  const [queue, setQueue] = useState<number[]>(() => notes.map((_, i) => i));
  const [known, setKnown] = useState<Set<number>>(new Set());
  const [turn, setTurn] = useState(0);

  const current = queue[0];
  const note = current !== undefined ? notes[current] : null;

  function gotIt() {
    if (current === undefined) return;
    const rest = queue.slice(1);
    setKnown((k) => new Set(k).add(current));
    if (rest.length === 0) {
      onDone();
      return;
    }
    setQueue(rest);
    setTurn((t) => t + 1);
  }

  function againLater() {
    if (queue.length < 2) return;
    setQueue([...queue.slice(1), queue[0]]);
    setTurn((t) => t + 1);
  }

  return (
    <View style={s.screen}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={{ paddingTop: topInset + 20, paddingHorizontal: 20, paddingBottom: bottomInset + 120 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.topb}>
          <CircleButton onPress={onClose} label="Close" glyph="close" />
          <View
            style={s.segs}
            accessibilityRole="progressbar"
            accessibilityLabel={`${known.size} of ${notes.length} notes done`}
          >
            {notes.map((_, i) => (
              <View
                key={i}
                style={[s.seg, known.has(i) ? s.segDone : i === current ? s.segNow : null]}
              />
            ))}
          </View>
          {/* Keeps the segments centred where the board's Listen button sits. */}
          <View style={s.topSpacer} />
        </View>

        {note ? (
          <View style={s.stack}>
            <View style={[s.back, s.back2]} />
            <View style={[s.back, s.back1]} />
            <Rise replayKey={turn} style={s.frontWrap}>
              <View style={s.front}>
                <View style={s.headRow}>
                  <Text style={s.no}>{String((current ?? 0) + 1).padStart(2, '0')}</Text>
                  {note.source && note.source.kind === 'book' ? (
                    <View style={s.chip}>
                      <Art name="doc" size={13} color={CHIP_INK} strokeWidth={2} />
                      <Text style={s.chipText} numberOfLines={1}>
                        {note.source.label ??
                          [note.source.bookTitle, note.source.page ? `p. ${note.source.page}` : null].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                  ) : note.eyebrow ? (
                    <View style={s.chip}>
                      <Text style={s.chipText} numberOfLines={1}>
                        {note.eyebrow}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={s.heading} accessibilityRole="header">
                  {note.heading}
                </Text>

                {note.formula ? (
                  <View style={s.formula}>
                    <Text style={s.formulaText}>{note.formula}</Text>
                  </View>
                ) : null}

                <View style={s.points}>
                  {note.points.map((p, i) => (
                    <View key={i} style={s.point}>
                      <View style={s.dot} />
                      <Text style={s.pointText}>{p}</Text>
                    </View>
                  ))}
                </View>

                {note.source && note.source.kind === 'notebook' ? (
                  <View style={s.footer}>
                    <View style={s.thumb}>
                      <NotebookPage width={38} height={48} />
                    </View>
                    <Text style={s.footerText} numberOfLines={2}>
                      {note.source.label ?? (note.source.page ? `From your notebook, page ${note.source.page}` : 'From your notebook')}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Rise>
          </View>
        ) : (
          <View style={s.empty}>
            <Glyph name="check" size={22} color={colors.muted} />
          </View>
        )}
      </ScrollView>

      <BottomBar bottomInset={bottomInset}>
        {queue.length > 1 ? <SoftButton label="Again later" onPress={againLater} /> : null}
        <PrimaryButton
          label="Got it"
          onPress={gotIt}
          disabled={!note}
          trailing={<Glyph name="arrowRight" size={18} color="#FFFFFF" strokeWidth={2.2} />}
          style={s.flex}
        />
      </BottomBar>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  topb: { minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  segs: { flex: 1, flexDirection: 'row', gap: 4, marginHorizontal: 14 },
  seg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E4E1EC' },
  segDone: { backgroundColor: '#7479EE' },
  segNow: { backgroundColor: '#1E2257' },
  topSpacer: { width: 44 },
  stack: { marginTop: 26, minHeight: 520 },
  back: { position: 'absolute', borderRadius: 30 },
  back2: { left: 22, right: 22, top: 18, bottom: -14, backgroundColor: '#F6E3A8', transform: [{ rotate: '2.5deg' }] },
  back1: { left: 10, right: 10, top: 8, bottom: -6, backgroundColor: '#FAE7B0', transform: [{ rotate: '-1.5deg' }] },
  frontWrap: { flex: 1 },
  front: {
    flex: 1,
    minHeight: 520,
    borderRadius: 30,
    backgroundColor: '#FFF1CC',
    padding: 22,
    boxShadow: '0 18px 34px rgba(154,100,0,0.16)',
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  no: { fontFamily: font.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.6, color: GOLD, fontVariant: ['tabular-nums'] },
  chip: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.7)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  chipText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: CHIP_INK, flexShrink: 1 },
  heading: {
    marginTop: 14,
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.5,
    color: INK,
  },
  formula: { marginTop: 16, borderRadius: 20, backgroundColor: '#FFFFFF', padding: 16, alignItems: 'center' },
  formulaText: { fontFamily: 'serif', fontStyle: 'italic', fontSize: 18, lineHeight: 25, color: '#1E2257', textAlign: 'center' },
  points: { gap: 12, marginTop: 18 },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: GOLD, marginTop: 8 },
  pointText: { flex: 1, fontFamily: font.medium, fontSize: 16, lineHeight: 23, color: INK },
  footer: {
    marginTop: 'auto',
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.6)',
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  thumb: { width: 38, height: 48, borderRadius: 8, overflow: 'hidden' },
  footerText: { flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: CHIP_INK },
  empty: { paddingVertical: 60, alignItems: 'center' },
});
