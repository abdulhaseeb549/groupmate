import { ReactNode, useCallback, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Decor, Rise } from '../components/intro/motion';
import { font, Glyph, PillButton, tint } from '../components/intro/parts';
import { NightGlow, SceneBooks, SceneFocus, SceneSnap } from '../components/intro/WelcomeScenes';
import { colors, gradients, look } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';

/** Where the slides hand over: "Get started" creates an account, "Skip" signs in. */
export type WelcomeExit = 'signUp' | 'signIn';

type Slide = {
  bg: string;
  /** Skip sits on the scene colour: light on the dark scenes, navy on the yellow one. */
  dark: boolean;
  title: string;
  sub: string;
  Scene: (props: { play: boolean; loop: boolean }) => ReactNode;
};

const SLIDES: Slide[] = [
  { bg: look.periwinkle, dark: true, title: "Snap it.\nIt's planned.", sub: 'Timetable, deadlines, exams.', Scene: SceneSnap },
  { bg: look.sun, dark: false, title: 'Your books.\n25 minutes a day.', sub: 'Short notes, MCQs, written answers.', Scene: SceneBooks },
  { bg: look.night, dark: true, title: 'Study time.\nNothing else.', sub: 'An alarm rings. Other apps pause.', Scene: SceneFocus },
];

// The mockup stage: 390 wide, with the scene drawn above a sheet that starts at 585.
const STAGE_W = 390;
const STAGE_H = 585;
// .e-sheet: 28 top + headline 80 + 10 + sub 21 + 26 + 64 controls + 30 bottom.
const SHEET_H = 259;

/** EWelcome1–3: three slides shown once before the first sign-in. Swipe, Next, Skip or Get started. */
export function WelcomeScreen({ onDone }: { onDone: (exit: WelcomeExit) => void }) {
  const win = useWindowDimensions();
  // The real size of the screen area (the window can include system bars on Android).
  const [size, setSize] = useState({ width: win.width, height: win.height });
  const { width, height } = size;
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  // Slides play their entrance the first time they come a quarter into view, then stay put.
  const [reached, setReached] = useState(0);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x / Math.max(width, 1);
      setIndex(Math.min(SLIDES.length - 1, Math.max(0, Math.round(x))));
      const coming = Math.min(SLIDES.length - 1, Math.floor(x + 0.75));
      setReached((r) => Math.max(r, coming));
    },
    [width]
  );

  const goTo = useCallback(
    (next: number) => {
      scroller.current?.scrollTo({ x: next * width, animated: true });
      setReached((r) => Math.max(r, next));
    },
    [width]
  );

  const back = useCallback(() => goTo(index - 1), [goTo, index]);
  useHardwareBackHandler(back, index > 0);

  // Scale the stage down on short or narrow phones so the art never slides under the sheet.
  const sheetH = SHEET_H + insets.bottom;
  const room = height - sheetH;
  const scale = Math.min(1, width / STAGE_W, room / STAGE_H);
  const stageTop = Math.max(0, (room - STAGE_H * scale) / 2) - (STAGE_H * (1 - scale)) / 2;
  const topExtra = Math.max(0, insets.top - 20);

  return (
    <View
      style={[styles.screen, { backgroundColor: SLIDES[index].bg }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (w !== width || h !== height) setSize({ width: w, height: h });
      }}
    >
      <StatusBar style={SLIDES[index].dark ? 'light' : 'dark'} />
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {SLIDES.map((slide, i) => {
          const { Scene } = slide;
          const last = i === SLIDES.length - 1;
          const play = reached >= i;
          const loop = index === i;
          return (
            <View key={i} style={[styles.page, { width, height, backgroundColor: slide.bg }]}>
              {last ? <NightGlow width={width} height={height - 250} /> : null}
              <Decor
                style={[
                  styles.stage,
                  {
                    left: (width - STAGE_W) / 2,
                    top: stageTop,
                    transform: [{ scale }],
                  },
                ]}
              >
                <Scene play={play} loop={loop} />
              </Decor>

              <Pressable
                onPress={() => onDone('signIn')}
                accessibilityRole="button"
                accessibilityLabel="Skip"
                hitSlop={4}
                style={({ pressed }) => [styles.skip, { top: 20 + topExtra }, pressed && styles.pressed]}
              >
                <Text style={[styles.skipText, { color: slide.dark ? 'rgba(255,255,255,0.8)' : 'rgba(30,34,87,0.7)' }]}>
                  Skip
                </Text>
              </Pressable>

              {/* e-sheet rises once, on arrival; the later sheets are already in place when swiped to. */}
              <Rise distance={60} duration={700} style={styles.sheetWrap}>
                <View style={[styles.sheet, { paddingBottom: 30 + insets.bottom }]}>
                  <Rise delay={250} play={play}>
                    <Text style={styles.title} accessibilityRole="header">
                      {slide.title}
                    </Text>
                  </Rise>
                  <Rise delay={350} play={play}>
                    <Text style={styles.sub}>{slide.sub}</Text>
                  </Rise>
                  <Rise delay={450} play={play} style={styles.controls}>
                    {last ? (
                      <PillButton label="Get started" onPress={() => onDone('signUp')} />
                    ) : (
                      <View style={styles.row}>
                        <View style={styles.dots} accessible accessibilityLabel={`Step ${i + 1} of ${SLIDES.length}`}>
                          {SLIDES.map((_, d) => (
                            <View key={d} style={[styles.dot, d === i && styles.dotOn]} />
                          ))}
                        </View>
                        <Pressable
                          onPress={() => goTo(i + 1)}
                          accessibilityRole="button"
                          accessibilityLabel="Next"
                          style={({ pressed }) => [styles.next, pressed && styles.nextPressed]}
                        >
                          <LinearGradient
                            colors={gradients.purpleDeep}
                            start={{ x: 0.5, y: 0 }}
                            end={{ x: 0.5, y: 1 }}
                            style={styles.nextFill}
                          >
                            <View style={styles.nextSheen} pointerEvents="none" />
                            <Glyph name="arrow" size={24} color="#FFFFFF" strokeWidth={2.4} />
                          </LinearGradient>
                        </Pressable>
                      </View>
                    )}
                  </Rise>
                </View>
              </Rise>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  page: {
    overflow: 'hidden',
  },
  stage: {
    position: 'absolute',
    width: STAGE_W,
    height: STAGE_H,
  },
  pressed: {
    opacity: 0.6,
  },
  // Skip: right 12, top 20, 44 high, 14.5/600.
  skip: {
    position: 'absolute',
    right: 12,
    height: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  skipText: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
  },
  sheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  // .e-sheet: #FAF9F7, 34 top corners, 28 24 30.
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingTop: 28,
    paddingHorizontal: 24,
  },
  // Page title: Cabinet Grotesk Bold 26/30 (owner's size rule, 5 Dec).
  title: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  // .a-sub at 15.5/21, 10 under the headline.
  sub: {
    fontFamily: font.medium,
    fontSize: 15.5,
    lineHeight: 21,
    color: colors.muted,
    marginTop: 10,
  },
  controls: {
    marginTop: 26,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // .e-dots: 8 dots 6 apart; the current one a 26-wide navy pill.
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: tint.dotIdle,
  },
  dotOn: {
    width: 26,
    backgroundColor: look.navy,
  },
  // .e-next: 64 round, purple gradient, 0 12 24 rgba(88,54,214,.32).
  next: {
    width: 64,
    height: 64,
    borderRadius: 32,
    boxShadow: '0 12px 24px rgba(88,54,214,0.32)',
  },
  nextPressed: {
    transform: [{ scale: 0.97 }],
  },
  nextFill: {
    flex: 1,
    borderRadius: 32,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextSheen: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 32,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
});
