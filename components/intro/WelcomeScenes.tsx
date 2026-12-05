import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors, look } from '../../theme';
import { Float, Pop, Twinkle, useReduceMotion, Wiggle } from './motion';
import { font, Glyph, GlyphName, miniCard, tint } from './parts';

/**
 * The three welcome scenes (agentbuild3.py b_welcome), laid out on the
 * mockup's 390-wide stage. WelcomeScreen scales the stage to the phone.
 * `play` starts the entrance (pops); `loop` runs the floating, twinkling
 * and marching while the slide is the one in view.
 */
type SceneProps = { play: boolean; loop: boolean };

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });
const sans = Platform.select({ ios: 'Arial', android: 'sans-serif', default: 'Arial, sans-serif' });

/** Two soft white circles, the backdrop on slides 1 and 2 and the sign-in top. */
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

// ---------------------------------------------------------------- slide 1: snap it, it's planned

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const TIMES = ['9:30', '11:00', '12:00', '1:00', '2:00', '3:00'];
const ROOMS: Record<string, string> = { MA: '204', DB: 'Lab 3', BI: 'Bio lab', PH: '112', EN: '301', EV: '210' };
// day column -> [row, code, span]
const WEEK: [number, string, number][][] = [
  [[0, 'MA', 1], [1, 'DB', 1], [3, 'PH', 1], [4, 'EN', 1]],
  [[0, 'PH', 1], [1, 'BI', 1], [4, 'MA', 1], [5, 'EV', 1]],
  [[0, 'MA', 1], [1, 'DB', 1], [3, 'EN', 1], [4, 'PH', 2]],
  [[0, 'MA', 1], [1, 'DB', 1], [3, 'BI', 2]],
  [[0, 'MA', 1], [1, 'DB', 2], [4, 'EV', 1]],
  [[0, 'EN', 1], [1, 'BI', 1]],
];

/** ab.paper(170, 214): the photographed paper timetable. */
function PaperTimetable() {
  const w = 170;
  const h = 214;
  const x0 = 44;
  const y0 = 62;
  const cw = (w - 56) / 6;
  const rh = (h - 78) / 6;
  return (
    <View style={styles.paper}>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <Rect width={w} height={h} rx={6} fill="#FBFAF4" />
        <Rect x={12} y={12} width={w - 24} height={26} rx={3} fill="#E9E6DA" />
        <SvgText x={w / 2} y={30} textAnchor="middle" fontFamily={serif} fontSize={w < 200 ? 8.5 : 11} fontWeight="700" fill="#4A463C">
          CSE 3B · TIME TABLE · SEM 3
        </SvgText>
        {DAYS.map((d, c) => (
          <SvgText
            key={d}
            x={x0 + cw * c + cw / 2}
            y={54}
            textAnchor="middle"
            fontFamily={sans}
            fontSize={8}
            fontWeight="700"
            fill="#6B665A"
          >
            {d}
          </SvgText>
        ))}
        {TIMES.map((t, r) => (
          <SvgText key={t} x={14} y={y0 + rh * r + rh / 2 + 3} fontFamily={sans} fontSize={7.5} fill="#6B665A">
            {t}
          </SvgText>
        ))}
        {Array.from({ length: 7 }, (_, c) => (
          <Path key={`c${c}`} d={`M${x0 + cw * c} ${y0}V${y0 + rh * 6}`} stroke="#C9C5B6" strokeWidth={0.8} />
        ))}
        {Array.from({ length: 7 }, (_, r) => (
          <Path key={`r${r}`} d={`M12 ${y0 + rh * r}H${x0 + cw * 6}`} stroke="#C9C5B6" strokeWidth={0.8} />
        ))}
        {WEEK.map((day, c) =>
          day.map(([r, code, span]) => {
            const cx = x0 + cw * c + cw / 2;
            const cy = y0 + rh * r + (rh * span) / 2;
            return [
              <SvgText
                key={`${c}-${r}`}
                x={cx}
                y={cy + 1}
                textAnchor="middle"
                fontFamily={sans}
                fontSize={9}
                fontWeight="700"
                fill="#3A372F"
              >
                {code}
              </SvgText>,
              <SvgText key={`${c}-${r}-room`} x={cx} y={cy + 10} textAnchor="middle" fontFamily={sans} fontSize={6} fill="#7B7668">
                {ROOMS[code]}
              </SvgText>,
            ];
          })
        )}
      </Svg>
    </View>
  );
}

/** The dotted yellow arrow from the paper to the cards; its dots march (e-dash, 1.2s). */
function MarchingArrow({ loop }: { loop: boolean }) {
  const reduce = useReduceMotion();
  const offset = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce || !loop) return;
    // An SVG attribute, so this one runs on the JS driver; it only runs while slide 1 is in view.
    const animation = Animated.loop(
      Animated.timing(offset, { toValue: -24, duration: 1200, easing: Easing.linear, useNativeDriver: false })
    );
    animation.start();
    return () => animation.stop();
  }, [reduce, loop, offset]);
  return (
    <Svg width={120} height={90} viewBox="0 0 120 90" style={{ position: 'absolute', left: 150, top: 150 }}>
      <AnimatedPath
        d="M6 84C10 36 50 10 108 14"
        fill="none"
        stroke={look.sun}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray="2 10"
        strokeDashoffset={offset}
      />
      <Path d="M98 4l12 10-13 9" fill="none" stroke={look.sun} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ClassCard({
  x,
  y,
  bg,
  ink,
  title,
  sub,
  delay,
  rotate,
  play,
}: {
  x: number;
  y: number;
  bg: string;
  ink: string;
  title: string;
  sub: string;
  delay: number;
  rotate: number;
  play: boolean;
}) {
  return (
    <Pop delay={delay} rotate={rotate} play={play} style={[miniCard, { left: x, top: y, width: 172, backgroundColor: bg }]}>
      <Text style={[styles.cardTitle, { color: ink }]}>{title}</Text>
      <Text style={[styles.cardSub, { color: ink }]}>{sub}</Text>
    </Pop>
  );
}

export function SceneSnap({ play, loop }: SceneProps) {
  return (
    <>
      <Halo size={420} inner={130} opacities={[0.07, 0.06]} style={{ left: -120, top: -140 }} />
      <Float play={loop} style={{ position: 'absolute', left: 22, top: 200 }}>
        <Pop delay={100} rotate={-9} play={play}>
          <PaperTimetable />
        </Pop>
      </Float>
      <MarchingArrow loop={loop} />
      <Float phase={1.2} play={loop} style={StyleSheet.absoluteFill}>
        <ClassCard x={196} y={236} bg={look.lavender} ink={look.lavenderInk} title="Maths" sub="9:30 · Room 204" delay={500} rotate={3} play={play} />
        <ClassCard x={182} y={318} bg={look.mintPale} ink={look.mintInk} title="DBMS" sub="11:00 · Lab 3" delay={650} rotate={-2} play={play} />
        <ClassCard x={200} y={400} bg="#FFF0EF" ink={tint.testInk} title="Maths test" sub="in 2 days" delay={800} rotate={4} play={play} />
      </Float>
      <Twinkle x={318} y={120} size={30} fill={look.sun} play={loop} />
      <Twinkle x={54} y={132} size={16} fill="#FFFFFF" delay={800} play={loop} />
      <Twinkle x={350} y={520} size={14} fill="#FFFFFF" delay={1400} play={loop} />
    </>
  );
}

// ---------------------------------------------------------------- slide 2: your books, 25 minutes a day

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
  play,
  children,
}: {
  x: number;
  y: number;
  rotate: number;
  delay: number;
  height?: number;
  label: string;
  labelColor: string;
  play: boolean;
  children: ReactNode;
}) {
  return (
    <Pop
      delay={delay}
      rotate={rotate}
      play={play}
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

export function SceneBooks({ play, loop }: SceneProps) {
  return (
    <>
      <Halo size={420} inner={130} opacities={[0.22, 0.2]} style={{ left: 120, top: -120 }} />
      <Float play={loop} style={{ position: 'absolute', left: 34, top: 250 }}>
        <Pop delay={100} rotate={-8} play={play} style={{ width: 156 }}>
          <View style={styles.coverShadow}>
            <View style={styles.cover}>
              <View style={styles.spine} />
              <View style={styles.coverGlyph}>
                <Glyph name="sigma" size={96} color="#FFFFFF" strokeWidth={1.3} />
              </View>
              <Text style={styles.coverTitle}>{'Engineering\nMaths'}</Text>
            </View>
          </View>
        </Pop>
      </Float>
      <Float phase={1.6} play={loop} style={StyleSheet.absoluteFill}>
        <StudyCard x={206} y={150} rotate={6} delay={450} label="8 NOTES" labelColor={colors.yellowText} play={play}>
          <Lines widths={[92, 78, 86, 60]} />
        </StudyCard>
        <StudyCard x={214} y={290} rotate={-4} delay={600} label="12 MCQs" labelColor={tint.mcqInk} play={play}>
          {OPTIONS.map(([bg, dot, w], i) => (
            <View key={i} style={[styles.option, { backgroundColor: bg }]}>
              <View style={[styles.optionDot, { backgroundColor: dot }]} />
              <View style={[styles.optionBar, { width: w, backgroundColor: dot }]} />
            </View>
          ))}
        </StudyCard>
        <StudyCard x={196} y={430} rotate={5} delay={750} height={100} label="5 MARKS" labelColor={look.blushInk} play={play}>
          <Lines widths={[88, 94, 70]} color={tint.marksBar} />
        </StudyCard>
      </Float>
      <Twinkle x={60} y={150} size={26} fill={look.navy} play={loop} />
      <Twinkle x={330} y={108} size={14} fill="#FFFFFF" delay={900} play={loop} />
    </>
  );
}

// ---------------------------------------------------------------- slide 3: study time, nothing else

const RING = 236;
const RING_W = 16;
const RING_R = (RING - RING_W) / 2;
const RING_C = 2 * Math.PI * RING_R;

/** The yellow arc draws itself in (e-draw, 1.6s from .3s) to 70% of the ring. */
function DrawnRing({ play }: { play: boolean }) {
  const reduce = useReduceMotion();
  const offset = useRef(new Animated.Value(reduce ? RING_C * 0.3 : RING_C)).current;
  useEffect(() => {
    if (reduce) {
      offset.setValue(RING_C * 0.3);
      return;
    }
    if (!play) return;
    const animation = Animated.timing(offset, {
      toValue: RING_C * 0.3,
      duration: 1600,
      delay: 300,
      easing: Easing.bezier(0.3, 0.7, 0.2, 1),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [reduce, play, offset]);
  return (
    <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={RING / 2} cy={RING / 2} r={RING_R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={RING_W} />
      <AnimatedCircle
        cx={RING / 2}
        cy={RING / 2}
        r={RING_R}
        fill="none"
        stroke={look.sun}
        strokeWidth={RING_W}
        strokeLinecap="round"
        strokeDasharray={`${RING_C} ${RING_C}`}
        strokeDashoffset={offset}
      />
    </Svg>
  );
}

function LockedApp({ icon, x, y, delay, play }: { icon: GlyphName; x: number; y: number; delay: number; play: boolean }) {
  return (
    <Pop delay={delay} play={play} style={{ position: 'absolute', left: x, top: y }}>
      <View style={styles.app}>
        <Glyph name={icon} size={26} color="rgba(255,255,255,0.55)" />
        <View style={styles.appLock}>
          <Glyph name="lock" size={13} color={look.sun} strokeWidth={2.4} />
        </View>
      </View>
    </Pop>
  );
}

/** radial-gradient(90% 60% at 50% 46%, #34377A 0%, #14152F 75%) over the scene area, at phone size. */
export function NightGlow({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <RadialGradient
          id="night"
          cx={width / 2}
          cy={height * 0.46}
          rx={width * 0.9}
          ry={height * 0.6}
          fx={width / 2}
          fy={height * 0.46}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#34377A" />
          <Stop offset="0.75" stopColor={look.night} />
          <Stop offset="1" stopColor={look.night} />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#night)" />
    </Svg>
  );
}

export function SceneFocus({ play, loop }: SceneProps) {
  return (
    <>
      <Float play={loop} style={{ position: 'absolute', left: 77, top: 150, width: RING, height: RING }}>
        <DrawnRing play={play} />
        <View style={[StyleSheet.absoluteFill, styles.ringCentre]}>
          <Text style={styles.clock}>25:00</Text>
          <Text style={styles.focus}>FOCUS</Text>
        </View>
        <Wiggle play={loop} style={styles.bell}>
          <Glyph name="bell" size={28} color={look.navy} strokeWidth={2} />
        </Wiggle>
      </Float>
      <LockedApp icon="play" x={88} y={430} delay={900} play={play} />
      <LockedApp icon="chat" x={167} y={446} delay={1050} play={play} />
      <LockedApp icon="game" x={246} y={430} delay={1200} play={play} />
      <Twinkle x={44} y={120} size={18} fill="#FFFFFF" delay={500} play={loop} />
      <Twinkle x={330} y={380} size={14} fill={look.sun} delay={1200} play={loop} />
    </>
  );
}

const styles = StyleSheet.create({
  paper: {
    width: 170,
    height: 214,
    borderRadius: 6,
    backgroundColor: '#FBFAF4',
    boxShadow: '0 18px 30px rgba(0,0,0,0.35)',
  },
  cardTitle: {
    fontFamily: font.display,
    fontSize: 17,
    lineHeight: 21,
    letterSpacing: -0.3,
  },
  cardSub: {
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
    opacity: 0.75,
  },
  cardLabel: {
    fontFamily: font.bold,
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
  coverGlyph: {
    position: 'absolute',
    right: -14,
    top: -10,
    opacity: 0.5,
  },
  coverTitle: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 22,
    letterSpacing: -0.4,
    color: '#FFFFFF',
  },
  ringCentre: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  clock: {
    fontFamily: font.display,
    fontSize: 62,
    lineHeight: 64,
    letterSpacing: -2.4,
    color: '#FFFFFF',
  },
  focus: {
    fontFamily: font.bold,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 0.5,
    color: look.sun,
    marginTop: 4,
  },
  bell: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: look.sun,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 12px 24px rgba(255,205,77,0.35)',
  },
  app: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appLock: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: look.night,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
