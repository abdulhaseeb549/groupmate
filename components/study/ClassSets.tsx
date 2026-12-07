import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PressScale } from '../home/homeMotion';
import { firstName, ordinal, SharedSet, sharedSetApi } from '../../state/sharedSets';
import { colors, look } from '../../theme';
import { FrontIcon } from './frontIcons';
import { subjectHues } from './frontParts';
import { card, font } from './ui';

/** The newest few; older ones leave the list after 60 days on the server. */
const SHOWN = 4;

/**
 * Sets shared with you (migration 0042), read again whenever the screens
 * over the tabs close (a set was just played or shared). Null while loading
 * or when sharing isn't on the server yet.
 */
export function useSharedSets(paused: boolean): SharedSet[] | null {
  const [sets, setSets] = useState<SharedSet[] | null>(null);
  useEffect(() => {
    if (paused) return;
    let alive = true;
    void sharedSetApi.list().then((out) => {
      if (alive) setSets(out.ok ? out.data : null);
    });
    return () => {
      alive = false;
    };
  }, [paused]);
  return sets;
}

/**
 * Board ShareStudy: "From your class", in My subjects' own rows. A set you
 * haven't taken has Start; one you have shows your place ("2nd of 31").
 */
export function ClassSetsCard({ sets, onOpen }: { sets: SharedSet[]; onOpen: (set: SharedSet) => void }) {
  const shown = sets.slice(0, SHOWN);
  const classes = [...new Set(shown.map((s) => s.spaceName).filter(Boolean))] as string[];
  const fromClass = classes.length > 0;
  const hues = subjectHues(shown.map((s) => s.subject ?? s.title));
  return (
    <View style={[card, c.card]}>
      <View style={c.head}>
        <Text style={c.h2} accessibilityRole="header">
          {fromClass ? 'From your class' : 'Shared with you'}
        </Text>
        {classes.length === 1 ? (
          <Text style={c.cnt} numberOfLines={1}>
            {classes[0]}
          </Text>
        ) : null}
      </View>
      {shown.map((s, i) => {
        const hue = hues[i];
        const who = s.mine ? 'You' : firstName(s.sharerName);
        const meta = `${who} · ${s.took} took it`;
        const placed = s.myRank != null;
        const label = placed ? `you came ${ordinal(s.myRank!)} of ${s.took}` : 'Start';
        return (
          <PressScale
            key={s.quizId}
            onPress={() => onOpen(s)}
            accessibilityRole="button"
            accessibilityLabel={`${s.title}, ${meta}, ${label}`}
            containerStyle={i > 0 ? c.rowGap : undefined}
            style={c.row}
          >
            <LinearGradient
              colors={[hue.tint, '#FFFFFF']}
              locations={[0, 0.88]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View style={c.icon}>
              <FrontIcon name={hue.icon} size={20} color={hue.mark} strokeWidth={2} />
            </View>
            <View style={c.text}>
              <Text style={c.name} numberOfLines={1}>
                {s.title}
              </Text>
              <Text style={c.meta} numberOfLines={1}>
                {meta}
              </Text>
            </View>
            {placed ? (
              <View style={c.place}>
                <Text style={c.placeText}>
                  {ordinal(s.myRank!)} of {s.took}
                </Text>
              </View>
            ) : (
              <View style={c.start}>
                <Text style={c.startText}>Start</Text>
              </View>
            )}
          </PressScale>
        );
      })}
    </View>
  );
}

// My subjects' card and rows (StudyFront .subj / .srow), so the two read as one family.
const c = StyleSheet.create({
  card: { marginTop: 16, paddingTop: 12, paddingHorizontal: 10, paddingBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: 6, paddingBottom: 10 },
  h2: { fontFamily: font.medium, fontSize: 17, lineHeight: 22, color: colors.ink },
  cnt: { flexShrink: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  rowGap: { marginTop: 8 },
  row: {
    height: 68,
    borderRadius: 20,
    paddingLeft: 10,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
    boxShadow: 'inset 0 0 0 1px rgba(17,17,17,0.04)',
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 4px 10px rgba(28,22,51,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  meta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: colors.muted },
  start: {
    height: 36,
    paddingHorizontal: 15,
    borderRadius: 18,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.purple },
  place: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.lavenderInk, fontVariant: ['tabular-nums'] },
});
