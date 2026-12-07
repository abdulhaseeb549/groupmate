import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorNote, SoftButton } from '../../start/parts';
import { boardShown, useFocusBoard, weekStartIst } from '../../../state/focusBoard';
import { colors } from '../../../theme';
import { BoardRows, BoardSkeleton } from './BoardRows';
import { Appear, font, GlassCircle, Segmented } from './parts';
import { StatusScrim } from '../../StatusScrim';

/**
 * Board QBoard: the class's focus minutes this week or last week, ranked.
 * Reached from QClass ("See all") and from TDone's class rank.
 */

type Week = 'this' | 'last';

export function FocusBoardScreen({ spaceId, spaceName, onClose }: { spaceId: string; spaceName: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [week, setWeek] = useState<Week>('this');
  const [tries, setTries] = useState(0);
  const load = useFocusBoard(spaceId, weekStartIst(week === 'this' ? 0 : -1), `${tries}`);
  const all = load.status === 'ready' ? load.rows : [];
  const shown = boardShown(all);
  const empty = load.status === 'ready' && shown.every((r) => r.minutes === 0);

  return (
    <View style={[StyleSheet.absoluteFill, b.page]} accessibilityViewIsModal>
      <StatusBar style="dark" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[b.pad, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40 }]}>
        <View style={b.topb}>
          <GlassCircle tone="white" glyph="back" label="Back" onPress={onClose} />
        </View>
        <Text style={b.h1} accessibilityRole="header">
          Focus board
        </Text>
        <Text style={b.sub} numberOfLines={1}>
          {spaceName} · minutes focused
        </Text>
        <View style={b.segGap}>
          <Segmented
            label="Week"
            options={[
              { value: 'this', label: 'This week' },
              { value: 'last', label: 'Last week' },
            ]}
            value={week}
            onChange={setWeek}
          />
        </View>

        {load.status === 'error' ? (
          <View style={b.errorBox}>
            <ErrorNote>{load.message}</ErrorNote>
            <View style={b.retry}>
              <SoftButton label="Try again" onPress={() => setTries((n) => n + 1)} />
            </View>
          </View>
        ) : (
          <View style={b.card}>
            {load.status === 'loading' ? (
              <BoardSkeleton rows={5} />
            ) : empty ? (
              <Appear key={week}>
                <View style={b.empty}>
                  <Text style={b.emptyTitle}>{week === 'this' ? 'No focus yet this week' : 'No focus last week'}</Text>
                  <Text style={b.meta}>Every session of a minute or more counts here.</Text>
                </View>
              </Appear>
            ) : (
              <BoardRows key={week} rows={shown} all={all} />
            )}
          </View>
        )}
        <Text style={b.foot}>New week on Monday</Text>
      </ScrollView>
      <StatusScrim />
    </View>
  );
}

const b = StyleSheet.create({
  page: { backgroundColor: colors.bg, zIndex: 51, elevation: 51 },
  pad: { paddingHorizontal: 20 },
  topb: { height: 44, flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 10, fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.5, color: colors.ink },
  sub: { marginTop: 4, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  segGap: { marginTop: 14 },
  card: {
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 4,
    overflow: 'hidden',
    boxShadow: '0 10px 24px rgba(28,22,51,0.06), 0 0 0 0.5px rgba(17,17,17,0.06)',
  },
  empty: { paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center', gap: 4 },
  emptyTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink, textAlign: 'center' },
  meta: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted, textAlign: 'center' },
  errorBox: { marginTop: 14, gap: 12 },
  retry: { alignSelf: 'flex-start' },
  foot: { marginTop: 12, textAlign: 'center', fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
});
