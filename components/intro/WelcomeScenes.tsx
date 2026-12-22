import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, look } from '../../theme';
import { Float, Pop, Twinkle } from './motion';
import { font, miniCard, tint } from './parts';

/**
 * The welcome scene (agentbuild3.py b_welcome): a book, and the notes, MCQs
 * and written answers it turns into. Laid out on the mockup's 390-wide stage;
 * WelcomeScreen scales the stage to the phone.
 */

/** Two soft white circles, the backdrop here and on the sign-in top. */
export function Halo({
  size,
  inner,
  opacities,
  style,
}: {
  size: number;
  inner: number;
  opacities: [number, number];
  style: object;
}) {
  const c = size / 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={[{ position: 'absolute' }, style]}>
      <Circle cx={c} cy={c} r={c - 2} fill="#FFFFFF" opacity={opacities[0]} />
      <Circle cx={c} cy={c} r={inner} fill="#FFFFFF" opacity={opacities[1]} />
    </Svg>
  );
}

function Lines({ widths, color = tint.track }: { widths: number[]; color?: string }) {
  return (
    <>
      {widths.map((w, i) => (
        <View key={i} style={[styles.line, { width: `${w}%`, backgroundColor: color }]} />
      ))}
    </>
  );
}

function StudyCard({
  x,
  y,
  rotate,
  delay,
  height = 120,
  label,
  labelColor,
  children,
}: {
  x: number;
  y: number;
  rotate: number;
  delay: number;
  height?: number;
  label: string;
  labelColor: string;
  children: ReactNode;
}) {
  return (
    <Pop
      delay={delay}
      rotate={rotate}
      style={[miniCard, { left: x, top: y, width: 150, height, paddingVertical: 12, paddingHorizontal: 12, backgroundColor: '#FFFFFF' }]}
    >
      <Text style={[styles.cardLabel, { color: labelColor }]}>{label}</Text>
      {children}
    </Pop>
  );
}

const OPTIONS: [string, string, number][] = [
  ['#F4F2F8', '#C9C4D6', 60],
  [look.mintPale, '#20A875', 76],
  ['#F4F2F8', '#C9C4D6', 48],
];

export function SceneBooks() {
  return (
    <>
      <Halo size={420} inner={130} opacities={[0.22, 0.2]} style={{ left: 120, top: -120 }} />
      <Float style={{ position: 'absolute', left: 34, top: 250 }}>
        <Pop delay={100} rotate={-8} style={{ width: 156 }}>
          <View style={styles.coverShadow}>
            <View style={styles.cover}>
              <View style={styles.spine} />
              <Text style={styles.coverTitle}>Biology</Text>
            </View>
          </View>
        </Pop>
      </Float>
      <Float phase={1.6} style={StyleSheet.absoluteFill}>
        <StudyCard x={206} y={150} rotate={6} delay={450} label="8 NOTES" labelColor={colors.yellowText}>
          <Lines widths={[92, 78, 86, 60]} />
        </StudyCard>
        <StudyCard x={214} y={290} rotate={-4} delay={600} label="12 MCQs" labelColor={tint.mcqInk}>
          {OPTIONS.map(([bg, dot, w], i) => (
            <View key={i} style={[styles.option, { backgroundColor: bg }]}>
              <View style={[styles.optionDot, { backgroundColor: dot }]} />
              <View style={[styles.optionBar, { width: w, backgroundColor: dot }]} />
            </View>
          ))}
        </StudyCard>
        <StudyCard x={196} y={430} rotate={5} delay={750} height={100} label="5 MARKS" labelColor={look.blushInk}>
          <Lines widths={[88, 94, 70]} color={tint.marksBar} />
        </StudyCard>
      </Float>
      <Twinkle x={60} y={150} size={26} fill={look.navy} />
      <Twinkle x={330} y={108} size={14} fill="#FFFFFF" delay={900} />
    </>
  );
}

const styles = StyleSheet.create({
  cardLabel: {
    fontFamily: font.medium,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.4,
  },
  line: {
    height: 7,
    borderRadius: 4,
    marginTop: 7,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 18,
    borderRadius: 9,
    marginTop: 6,
    paddingHorizontal: 6,
  },
  optionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  optionBar: {
    height: 5,
    borderRadius: 3,
    opacity: 0.5,
  },
  coverShadow: {
    height: 204,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    boxShadow: '0 22px 34px rgba(30,34,87,0.3)',
  },
  cover: {
    flex: 1,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    overflow: 'hidden',
    backgroundColor: look.periwinkle,
    justifyContent: 'flex-end',
    paddingTop: 14,
    paddingRight: 14,
    paddingBottom: 14,
    paddingLeft: 22,
  },
  spine: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 10,
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  coverTitle: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 18,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
});
