import { useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { fadeLayer, shadowRoom } from '../fadeLayer';
import { Icon } from '../Icon';
import { NotePage } from '../../state/studyQuiz';
import { colors, look, radius, type } from '../../theme';
import { font, Glyph, PrimaryButton, SoftButton } from './ui';

const ROOM = shadowRoom();

type Props = {
  pages: NotePage[];
  /** The Study screen's preview: two points per card. */
  compact?: boolean;
  /** Board GNotes: the full-screen reader, big card filling the space, 56px arrows. */
  full?: boolean;
  /** Tap on the card (preview only) — opens the full reader. */
  onOpen?: () => void;
  /** Tells the parent which card is showing (the reader's "2 / 6"). */
  onIndexChange?: (index: number) => void;
  /** Full reader: "Done" on the last card. */
  onDone?: () => void;
};

// How far a card slides when it leaves or arrives, and how far a finger has
// to drag before a swipe counts.
const SLIDE = 36;
const SWIPE = 40;

/**
 * Points to remember (board GStudy): one flashcard at a time, the next card
 * peeking out behind it, a segment per card and two round arrows.
 *
 * A stack rather than a horizontal pager: the board shows a single
 * full-width card with the next one tucked BEHIND it, which a pager can't
 * draw. Swipe or tap an arrow; the card slides and fades out, the next one
 * slides in from the other side. Native driver throughout.
 */
export function NotePager({ pages, compact = false, full = false, onOpen, onIndexChange, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  indexRef.current = index;
  const shift = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const busy = useRef(false);

  function settle() {
    Animated.spring(shift, { toValue: 0, useNativeDriver: true, speed: 20, bounciness: 6 }).start();
  }

  function go(delta: number) {
    const next = indexRef.current + delta;
    if (busy.current || next < 0 || next >= pages.length) {
      settle();
      return;
    }
    busy.current = true;
    Animated.parallel([
      Animated.timing(shift, { toValue: -delta * SLIDE, duration: 130, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 0, duration: 130, useNativeDriver: true }),
    ]).start(() => {
      setIndex(next);
      onIndexChange?.(next);
      shift.setValue(delta * SLIDE);
      Animated.parallel([
        Animated.timing(shift, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start(() => {
        busy.current = false;
      });
    });
  }
  const goRef = useRef(go);
  goRef.current = go;

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        if (!busy.current) shift.setValue(g.dx * 0.6);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx <= -SWIPE) goRef.current(1);
        else if (g.dx >= SWIPE) goRef.current(-1);
        else settle();
      },
      onPanResponderTerminate: () => settle(),
    })
  ).current;

  if (pages.length === 0) return null;
  const page = pages[Math.min(index, pages.length - 1)];
  const points = compact ? page.points.slice(0, 2) : page.points;
  const hasMore = index < pages.length - 1;

  const cardBody = (
    <>
      <Text style={styles.eyebrow} numberOfLines={1}>
        {page.eyebrow}
      </Text>
      <Text style={full ? styles.headingFull : styles.heading} numberOfLines={full ? 4 : 3}>
        {page.heading}
      </Text>
      {full ? <View style={styles.hair} /> : null}
      <View style={full ? styles.pointsFull : styles.points}>
        {points.map((point, p) => (
          <View key={p} style={full ? styles.pointRowFull : styles.pointRow}>
            <View style={full ? styles.bulletFull : styles.bullet} />
            <Text style={full ? styles.pointTextFull : styles.pointText}>{point}</Text>
          </View>
        ))}
      </View>
    </>
  );

  if (full) {
    // Board FNotes: a butter card on two tilted ones, the card's number big,
    // its heading in the display face; Previous / Next in the thumb zone.
    return (
      <View style={styles.fullOuter}>
        <View style={styles.fullStage}>
          <View pointerEvents="none" style={[styles.backer, styles.backerFar]} />
          <View pointerEvents="none" style={[styles.backer, styles.backerNear]} />
          {/* The fade lives on a wrapper, never on the card: Android would show the card's shadow through it as a grey box. */}
          <Animated.View
            {...pan.panHandlers}
            {...fadeLayer}
            style={[styles.flex, ROOM, { opacity: fade, transform: [{ translateX: shift }] }]}
          >
            <View style={styles.butter}>
              <View style={styles.butterTop}>
                <Text style={styles.butterNum}>{String(index + 1).padStart(2, '0')}</Text>
                {page.eyebrow ? (
                  <View style={styles.butterChip}>
                    <Glyph name="book" size={13} color={look.butterInk} strokeWidth={2} />
                    <Text style={styles.butterChipText} numberOfLines={1}>
                      {page.eyebrow}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.butterHeading} numberOfLines={4}>
                {page.heading}
              </Text>
              <View style={styles.butterPoints}>
                {page.points.map((point, p) => (
                  <View key={p} style={styles.pointRowFull}>
                    <View style={styles.butterBullet} />
                    <Text style={styles.butterPoint}>{point}</Text>
                  </View>
                ))}
              </View>
            </View>
          </Animated.View>
        </View>
        <View style={styles.fullActions}>
          <SoftButton label="Previous" onPress={() => go(-1)} disabled={index === 0} />
          <PrimaryButton
            label={hasMore ? 'Next' : 'Done'}
            onPress={() => (hasMore ? go(1) : onDone?.())}
            trailing={hasMore ? <Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} /> : null}
            style={styles.flex}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.outer}>
      <View>
        {/* The next card, tucked behind: says "there is more". */}
        {hasMore ? <View pointerEvents="none" style={[styles.card, styles.peek]} /> : null}
        <Animated.View
          {...pan.panHandlers}
          {...fadeLayer}
          style={[ROOM, { opacity: fade, transform: [{ translateX: shift }] }]}
        >
          <View style={[styles.card, styles.front]}>
            {onOpen ? (
              <Pressable
                onPress={onOpen}
                accessibilityRole="button"
                accessibilityLabel="Open points to remember"
                style={styles.frontInner}
              >
                {cardBody}
              </Pressable>
            ) : (
              cardBody
            )}
          </View>
        </Animated.View>
      </View>

      <View style={styles.footer}>
        <View
          style={styles.progress}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Card ${index + 1} of ${pages.length}`}
        >
          {pages.map((_, i) => (
            <View key={i} style={[styles.seglet, i === index && styles.segletNow]} />
          ))}
        </View>
        <Arrow name="chevronLeft" disabled={index === 0} onPress={() => go(-1)} label="Previous pointer" />
        <Arrow name="chevronRight" disabled={!hasMore} onPress={() => go(1)} label="Next pointer" emphasis />
      </View>
    </View>
  );
}

function Arrow({
  name,
  disabled,
  onPress,
  label,
  emphasis,
}: {
  name: 'chevronLeft' | 'chevronRight';
  disabled: boolean;
  onPress: () => void;
  label: string;
  emphasis?: boolean;
}) {
  const lit = emphasis && !disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.arrow,
        lit ? styles.arrowLit : styles.arrowQuiet,
        pressed && !disabled && styles.arrowPressed,
      ]}
    >
      <Icon name={name} size={18} color={disabled ? '#C9C6D1' : lit ? colors.purple : colors.muted} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    gap: 12,
  },
  card: {
    backgroundColor: '#1B1A22',
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.06)',
    shadowColor: '#1C1633',
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  peek: {
    position: 'absolute',
    left: 14,
    right: 14,
    top: 10,
    bottom: -8,
    // The dark card at 35% over the page, as a solid colour: a see-through
    // card shows its own shadow through it on Android.
    backgroundColor: '#ACABAD',
    borderColor: 'transparent',
    elevation: 0,
    shadowOpacity: 0,
  },
  front: {
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 18,
    gap: 12,
  },
  eyebrow: {
    fontFamily: type.metadata.fontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#B9A9F5',
  },
  heading: {
    fontFamily: type.pageTitle.fontFamily,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  points: {
    gap: 8,
  },
  pointRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#B9A9F5',
    marginTop: 7,
  },
  pointText: {
    flex: 1,
    fontFamily: type.caption.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.78)',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingTop: 4,
  },
  progress: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  seglet: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.track,
  },
  segletNow: {
    flex: 2.4,
    backgroundColor: colors.purple,
  },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowQuiet: {
    backgroundColor: 'rgba(21,21,26,0.04)',
  },
  arrowLit: {
    backgroundColor: colors.purpleSoft,
  },
  frontInner: {
    gap: 12,
  },
  fullOuter: {
    flex: 1,
    gap: 20,
  },
  fullStage: {
    flex: 1,
    marginHorizontal: 10,
  },
  side: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '100%',
    backgroundColor: '#B7B6B8',
    borderColor: 'transparent',
    elevation: 0,
    shadowOpacity: 0,
    transform: [{ scale: 0.94 }],
  },
  sideLeft: {
    left: '-104%',
  },
  sideRight: {
    left: '104%',
  },
  frontFull: {
    flex: 1,
    paddingVertical: 28,
    paddingHorizontal: 24,
    gap: 18,
  },
  headingFull: {
    fontFamily: type.pageTitle.fontFamily,
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -0.9,
    color: '#FFFFFF',
  },
  hair: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  pointsFull: {
    gap: 16,
  },
  pointRowFull: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  bulletFull: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#B9A9F5',
    marginTop: 8,
  },
  pointTextFull: {
    flex: 1,
    fontFamily: type.caption.fontFamily,
    fontSize: 16,
    lineHeight: 23,
    color: 'rgba(255,255,255,0.78)',
  },
  segletPast: {
    backgroundColor: '#B9A9F5',
  },
  bigArrow: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigPrev: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bigNextShadow: {
    borderRadius: 28,
    shadowColor: '#5836D6',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
    backgroundColor: colors.purple,
  },
  dimmed: {
    opacity: 0.45,
  },
  pressedLift: {
    transform: [{ scale: 0.95 }],
  },
  flat: {
    elevation: 0,
    shadowOpacity: 0,
  },
  flex: {
    flex: 1,
  },
  fullActions: {
    flexDirection: 'row',
    gap: 10,
  },
  backer: {
    position: 'absolute',
    borderRadius: 30,
  },
  backerFar: {
    left: 22,
    right: 22,
    top: 18,
    bottom: -14,
    backgroundColor: '#F6E3A8',
    transform: [{ rotate: '2.5deg' }],
  },
  backerNear: {
    left: 10,
    right: 10,
    top: 8,
    bottom: -6,
    backgroundColor: '#FAE7B0',
    transform: [{ rotate: '-1.5deg' }],
  },
  butter: {
    flex: 1,
    borderRadius: 30,
    backgroundColor: look.butter,
    padding: 22,
    boxShadow: '0 18px 34px rgba(154,100,0,0.16)',
  },
  butterTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  butterNum: {
    fontFamily: font.display,
    fontSize: 44,
    lineHeight: 46,
    letterSpacing: -1.5,
    color: '#E0A400',
  },
  butterChip: {
    flexShrink: 1,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.7)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  butterChipText: {
    flexShrink: 1,
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
    color: look.butterInk,
  },
  butterHeading: {
    marginTop: 14,
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.8,
    color: '#3A2C00',
  },
  butterPoints: {
    marginTop: 18,
    gap: 12,
  },
  butterBullet: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E0A400',
    marginTop: 8,
  },
  butterPoint: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 23,
    color: '#3A2C00',
  },
  arrowPressed: {
    transform: [{ scale: 0.94 }],
  },
});
