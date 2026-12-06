import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Icon } from '../Icon';
import { PressScale, usePop } from './homeMotion';
import { SHEEN, Sheen } from './Sheen';
import { look } from '../../theme';

/**
 * Board RHomeB "Up next": one yellow bar, the only loud thing on the sheet.
 * A task opens its detail sheet (where its help and first step live); a
 * personal deadline has no page of its own, so its round button ticks it
 * off instead of pretending to start something.
 */

const MANROPE = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
};
// Board drawing colours (no token).
const FLASK_LIQUID = '#5CCB97';
const SUB_INK = 'rgba(30,34,87,0.72)';

type Props = {
  title: string;
  /** "TODAY 6 PM" — already upper case. */
  when: string;
  sub: string;
  /** The flask for a lab, a page for everything else. */
  art: 'flask' | 'page';
  /** Task: opens it. */
  onOpen?: () => void;
  /** Deadline: ticks it off. */
  onDone?: () => void;
};

export function UpNextBar({ title, when, sub, art, onOpen, onDone }: Props) {
  const { scale, pop } = usePop();
  const [ticked, setTicked] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  // A new item took the bar: its button starts unticked.
  useEffect(() => setTicked(false), [title, when]);

  const body = (
    <>
      <View style={styles.tile}>
        {art === 'flask' ? <Flask /> : <Page />}</View>
      <View style={styles.text}>
        <Text style={styles.eyebrow} numberOfLines={1}>
          UP NEXT · {when}
        </Text>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text style={styles.sub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
    </>
  );

  if (onOpen) {
    return (
      <PressScale
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Up next: ${title}, due ${when.toLowerCase()}. ${sub}`}
        accessibilityHint="Opens the task"
        style={styles.bar}
      >
        <Sheen fill={SHEEN.sun} radius={24} />
        {body}
        <View style={styles.go}>
          <Sheen fill={SHEEN.navy} radius={23} />
          <Play />
        </View>
      </PressScale>
    );
  }

  return (
    <View style={styles.bar}>
      <Sheen fill={SHEEN.sun} radius={24} />
      <View style={styles.bodyRow} accessible accessibilityLabel={`Up next: ${title}, due ${when.toLowerCase()}. ${sub}`}>
        {body}
      </View>
      <PressScale
        onPress={() => {
          if (ticked) return;
          setTicked(true);
          pop();
          // A beat so the tick registers before the next item takes the bar.
          timer.current = setTimeout(() => onDone?.(), 300);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Mark ${title} done`}
        hitSlop={4}
        style={styles.go}
      >
        <Sheen fill={SHEEN.navy} radius={23} />
        <Animated.View style={{ transform: [{ scale }] }}>
          <Icon name="tick" size={18} color={look.sun} strokeWidth={3} />
        </Animated.View>
      </PressScale>
    </View>
  );
}

function Play() {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24">
      <Path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill={look.sun} />
    </Svg>
  );
}

/** The board's flask, as drawn. */
function Flask() {
  return (
    <Svg width={40} height={42} viewBox="0 0 40 42">
      <Path d="M14 2h12v4h-2v11l11 19a4 4 0 0 1-3.5 6h-23A4 4 0 0 1 5 36l11-19V6h-2z" fill="#fff" />
      <Path d="M9.6 28h20.8l4.6 8a4 4 0 0 1-3.5 6h-23A4 4 0 0 1 5 36z" fill={FLASK_LIQUID} />
      <Circle cx={16} cy={35} r={2} fill="#fff" />
      <Circle cx={23} cy={32} r={1.4} fill="#fff" />
    </Svg>
  );
}

/** Same hand as the flask: a white page with periwinkle lines and a mint corner. */
function Page() {
  return (
    <Svg width={40} height={42} viewBox="0 0 40 42">
      <Path d="M9 2h15l9 9v25a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" fill="#fff" />
      <Path d="M24 2l9 9h-6a3 3 0 0 1-3-3z" fill={FLASK_LIQUID} />
      <Rect x={11} y={18} width={16} height={3} rx={1.5} fill={look.periwinkle} />
      <Rect x={11} y={25} width={18} height={3} rx={1.5} fill={look.periwinkle} opacity={0.55} />
      <Rect x={11} y={32} width={11} height={3} rx={1.5} fill={look.periwinkle} opacity={0.55} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 88,
    borderRadius: 24,
    backgroundColor: look.sun,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    shadowColor: '#F0AA1E',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 12 },
    elevation: 5,
  },
  bodyRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tile: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontFamily: MANROPE.medium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.5,
    color: look.sunInk,
  },
  title: {
    fontFamily: MANROPE.medium,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.2,
    color: look.navy,
  },
  sub: {
    fontFamily: MANROPE.regular,
    fontSize: 12,
    lineHeight: 16,
    color: SUB_INK,
  },
  go: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
