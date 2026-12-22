import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Decor, Rise } from '../components/intro/motion';
import { font, PillButton } from '../components/intro/parts';
import { SceneBooks } from '../components/intro/WelcomeScenes';
import { colors, look } from '../theme';

// The mockup stage: 390 wide, with the scene drawn above a sheet that starts at 585.
const STAGE_W = 390;
const STAGE_H = 585;
// The sheet: 28 top + headline 60 + 10 + sub 21 + 26 + button 56 + the link's 44 row, 3 of it under the button.
const SHEET_H = 242;

/**
 * A new student's first page (22 Dec, in place of the three slides): what the
 * app does, Start, and a way in for people who have an account. Start leads to
 * the course and five questions (StartScreen).
 */
export function WelcomeScreen({ onStart, onSignIn }: { onStart: () => void; onSignIn: () => void }) {
  const win = useWindowDimensions();
  // The real size of the screen area (the window can include system bars on Android).
  const [size, setSize] = useState({ width: win.width, height: win.height });
  const { width, height } = size;
  const insets = useSafeAreaInsets();

  // Scale the stage down on short or narrow phones so the art never slides under the sheet.
  const room = height - (SHEET_H + insets.bottom);
  const scale = Math.min(1, width / STAGE_W, room / STAGE_H);
  const stageTop = Math.max(0, (room - STAGE_H * scale) / 2) - (STAGE_H * (1 - scale)) / 2;

  return (
    <View
      style={styles.screen}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (w !== width || h !== height) setSize({ width: w, height: h });
      }}
    >
      <StatusBar style="dark" />
      <Decor style={[styles.stage, { left: (width - STAGE_W) / 2, top: stageTop, transform: [{ scale }] }]}>
        <SceneBooks />
      </Decor>

      <Rise distance={60} duration={700} style={styles.sheetWrap}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
          <Rise delay={250}>
            <Text style={styles.title} accessibilityRole="header">
              {'Snap a page.\nGet questions.'}
            </Text>
          </Rise>
          <Rise delay={350}>
            <Text style={styles.sub}>From your own notes and books.</Text>
          </Rise>
          <Rise delay={450} style={styles.controls}>
            <PillButton label="Start" arrow={false} onPress={onStart} />
            <Pressable
              onPress={onSignIn}
              accessibilityRole="button"
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <Text style={styles.linkText}>I have an account</Text>
            </Pressable>
          </Rise>
        </View>
      </Rise>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: look.sun,
    overflow: 'hidden',
  },
  stage: {
    position: 'absolute',
    width: STAGE_W,
    height: STAGE_H,
  },
  sheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  // .e-sheet: #FAF9F7, 34 top corners.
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
  // 44 to tap; its words sit 9 under the button, as drawn.
  link: {
    marginTop: -3,
    height: 44,
    alignSelf: 'center',
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.purple,
  },
  pressed: {
    opacity: 0.6,
  },
});
