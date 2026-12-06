import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useSplashHeld } from '../state/splash';
import { useReduceMotion } from './home/homeMotion';

/**
 * The loading screen: the app icon, alive. Two cards rise, the tick is drawn,
 * the cap (the app's character) drops onto the cards with a small "ooh",
 * lands, blinks and smiles, the tassel swings; then it floats, blinks, and
 * now and then looks down at the tick.
 *
 * The mark is a 3D render played as two animated pictures with a clear
 * background (source: Web App\GroupMate design\motion\result3d\char.js,
 * splashStage; page splash-app.html):
 *   cap-intro  0 → 4.2 s, plays once (the last 0.6 s repeats the loop's start,
 *              so a late hand-over never shows a restart)
 *   cap-loop   3.6 → 8.6 s, repeats for as long as loading lasts
 * The ground behind it is native, so it fits any phone.
 *
 * It is mounted once at the root. Every <LoadingScreen /> holds it up (see
 * state/splash); it leaves with a fade when nothing holds it any more and the
 * cap has had time to land.
 */
const INTRO = require('../assets/splash/cap-intro.webp');
const LOOP = require('../assets/splash/cap-loop.webp');
const STILL = require('../assets/splash/cap-still.webp');

const BOX = 390 / 520;       // the picture's box, width / height
const INTRO_MS = 3600;       // where the intro meets the loop
const MIN_MS = 2000;         // the cap has landed, the tassel has swung, the name is in
const MIN_STILL_MS = 500;    // reduce motion: no animation to wait for
const NO_PICTURE_MS = 700;   // if the picture never draws, the clock starts anyway
const LATER_DELAY_MS = 250;  // after boot, a quick load never flashes this screen
const LINGER_MS = 140;       // one loading step handing over to the next
const OUT_MS = 320;
const WORD_AT_MS = 1420;     // just after the cap lands
const WORD = 'GroupMate';
/** The native start screen's colour (app.json). The gradient fades in over it. */
const START = '#6548EA';

export function SplashHost({ fontsReady }: { fontsReady: boolean }) {
  const held = useSplashHeld();
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();

  // null = hidden. A number = this showing; a new number starts the animation again.
  const [run, setRun] = useState<number | null>(0);
  const [looping, setLooping] = useState(false);
  const [drawnAt, setDrawnAt] = useState<number | null>(null);

  const fade = useRef(new Animated.Value(1)).current;
  const cover = useRef(new Animated.Value(1)).current;
  const letters = useRef([...WORD].map(() => new Animated.Value(0))).current;
  const loop = useRef<Image>(null);
  const shownAt = useRef(Date.now());
  const leaving = useRef(false);
  const runs = useRef(0);
  const visible = run !== null;

  // Each showing: the flat start colour lifts to the gradient, and everything starts over.
  useEffect(() => {
    if (run === null) return;
    shownAt.current = Date.now();
    leaving.current = false;
    setLooping(false);
    setDrawnAt(null);
    fade.setValue(1);
    letters.forEach((l) => l.setValue(0));
    cover.setValue(1);
    Animated.timing(cover, { toValue: 0, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // Never wait on a picture that failed to draw.
    const t = setTimeout(() => setDrawnAt((d) => d ?? Date.now()), NO_PICTURE_MS);
    return () => clearTimeout(t);
  }, [run, cover, fade, letters]);

  // The intro hands over to the loop at the frame they share.
  useEffect(() => {
    if (drawnAt === null || reduce || run === null) return;
    const t = setTimeout(() => {
      // Not on web: there the browser already plays it.
      try {
        loop.current?.startAnimating?.()?.catch(() => {});
      } catch {}
      setLooping(true);
    }, Math.max(0, drawnAt + INTRO_MS - Date.now()));
    return () => clearTimeout(t);
  }, [drawnAt, reduce, run]);

  // The name rises in after the cap lands (or at once, with reduce motion).
  useEffect(() => {
    if (drawnAt === null || !fontsReady || run === null) return;
    if (reduce) {
      letters.forEach((l) => l.setValue(1));
      return;
    }
    const t = setTimeout(() => {
      Animated.stagger(
        22,
        letters.map((l) => Animated.timing(l, { toValue: 1, duration: 380, easing: Easing.bezier(0.2, 0.9, 0.25, 1), useNativeDriver: true }))
      ).start();
    }, Math.max(0, drawnAt + WORD_AT_MS - Date.now()));
    return () => clearTimeout(t);
  }, [drawnAt, fontsReady, reduce, run, letters]);

  // Show while something holds it; leave once nothing does and the cap has landed.
  useEffect(() => {
    if (held) {
      if (leaving.current) {
        leaving.current = false;
        Animated.timing(fade, { toValue: 1, duration: 120, useNativeDriver: true }).start();
      }
      if (run !== null) return;
      const t = setTimeout(() => {
        runs.current += 1;
        setRun(runs.current);
      }, LATER_DELAY_MS);
      return () => clearTimeout(t);
    }
    if (run === null || leaving.current) return;
    let timer: ReturnType<typeof setTimeout>;
    const tryLeave = () => {
      const from = drawnAt ?? shownAt.current + NO_PICTURE_MS;
      const wait = from + (reduce ? MIN_STILL_MS : MIN_MS) - Date.now();
      if (wait > 0) {
        timer = setTimeout(tryLeave, wait);
        return;
      }
      leaving.current = true;
      Animated.timing(fade, { toValue: 0, duration: OUT_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
        if (finished && leaving.current) {
          leaving.current = false;
          setRun(null);
        }
      });
    };
    timer = setTimeout(tryLeave, LINGER_MS);
    return () => clearTimeout(timer);
  }, [held, run, drawnAt, reduce, fade]);

  if (!visible) return null;

  const boxW = Math.min(width, 500, height * 0.62);
  const boxH = boxW / BOX;
  const boxTop = height * 0.51 - boxH / 2;
  const drawn = () => setDrawnAt((d) => d ?? Date.now());

  return (
    <Animated.View
      style={[styles.host, { opacity: fade, transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [1.05, 1] }) }] }]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
    >
      <StatusBar style="light" />
      <LinearGradient
        colors={['#9A86FF', '#7253F2', '#4B2FD8', '#3520BE']}
        locations={[0, 0.36, 0.72, 1]}
        start={{ x: 0.22, y: 0 }}
        end={{ x: 0.78, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg width={520} height={520} style={styles.light} pointerEvents="none">
        <Defs>
          <RadialGradient id="splashLight" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#fff" stopOpacity={0.3} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={260} cy={260} r={260} fill="url(#splashLight)" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { opacity: cover }]} pointerEvents="none" />

      <View style={[styles.box, { width: boxW, height: boxH, top: boxTop, left: (width - boxW) / 2 }]} pointerEvents="none">
        {reduce ? (
          <Image source={STILL} style={StyleSheet.absoluteFill} contentFit="contain" onDisplay={drawn} onError={drawn} />
        ) : (
          <>
            <Image
              key={`intro-${run}`}
              source={INTRO}
              style={[StyleSheet.absoluteFill, looping && styles.gone]}
              contentFit="contain"
              priority="high"
              onDisplay={drawn}
              onError={drawn}
            />
            <Image
              key={`loop-${run}`}
              ref={loop}
              source={LOOP}
              autoplay={false}
              style={[StyleSheet.absoluteFill, !looping && styles.gone]}
              contentFit="contain"
            />
          </>
        )}
      </View>

      {fontsReady ? (
        <View style={[styles.word, { top: boxTop + (494 / 520) * boxH }]} pointerEvents="none">
          {[...WORD].map((ch, i) => (
            <Animated.Text
              key={i}
              style={[styles.letter, { opacity: letters[i], transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}
            >
              {ch}
            </Animated.Text>
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    backgroundColor: START,
    overflow: 'hidden',
  },
  light: {
    position: 'absolute',
    left: -140,
    top: -120,
  },
  cover: {
    backgroundColor: START,
  },
  box: {
    position: 'absolute',
  },
  gone: {
    opacity: 0,
  },
  word: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  letter: {
    fontFamily: 'InclusiveSans_500Medium',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: '#fff',
  },
});
