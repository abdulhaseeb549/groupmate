import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { PressScale } from '../home/homeMotion';
import { ErrorLine, font, Glyph, ink, RoundButton } from '../calendar/parts';
import { TimetableArt } from './TimetableArt';
import { look } from '../../theme';

type Props = {
  onClose: () => void;
  onCamera: () => void;
  onGallery: () => void;
  onPdf: () => void;
  busy: boolean;
  error: string | null;
};

/**
 * Board ASnap: the dark capture screen. The phone's own camera takes the
 * picture (the shutter opens it); the frame and the paper show what a good
 * shot looks like.
 */
export function SnapView({ onClose, onCamera, onGallery, onPdf, busy, error }: Props) {
  const insets = useSafeAreaInsets();
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const artWidth = Math.min(280, frame.w - 40, ((frame.h - 60) * 280) / 352);

  return (
    <View style={styles.screen}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="snapGlow" cx="50%" cy="42%" rx="60%" ry="35%">
            <Stop offset="0" stopColor={ink.snapGlow} />
            <Stop offset="1" stopColor={ink.snapBg} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#snapGlow)" />
      </Svg>

      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <RoundButton glyph="close" label="Close" tone="glass" onPress={onClose} />
        <Text style={styles.topTitle} accessibilityRole="header">
          Timetable
        </Text>
        <Pressable
          onPress={onPdf}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Pick a PDF"
          style={({ pressed }) => [styles.pdf, pressed && styles.pressed]}
        >
          <Glyph name="file" size={16} color="#fff" />
          <Text style={styles.pdfText}>PDF</Text>
        </Pressable>
      </View>

      <View style={styles.frame} onLayout={(e) => setFrame({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <Corner style={{ left: 0, top: 0 }} d="M4 30V12a8 8 0 0 1 8-8h18" />
        <Corner style={{ right: 0, top: 0 }} d="M4 4h18a8 8 0 0 1 8 8v18" />
        <Corner style={{ left: 0, bottom: 0 }} d="M4 4v18a8 8 0 0 0 8 8h18" />
        <Corner style={{ right: 0, bottom: 0 }} d="M30 4v18a8 8 0 0 1-8 8H4" />
        {artWidth > 80 ? (
          <View style={styles.paper}>
            <TimetableArt width={artWidth} />
          </View>
        ) : null}
      </View>

      <View style={styles.hintRow}>
        {error ? (
          <ErrorLine text={error} style={styles.error} />
        ) : (
          <View style={styles.hint}>
            <Glyph name="check" size={13} color="#7BE0B0" strokeWidth={3.2} />
            <Text style={styles.hintText}>Whole page in view</Text>
          </View>
        )}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 44 }]}>
        <Pressable
          onPress={onGallery}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Pick a photo"
          style={({ pressed }) => [styles.side, pressed && styles.pressed]}
        >
          <View style={styles.sideTile}>
            <Glyph name="picture" size={22} color="#fff" />
          </View>
          <Text style={styles.sideText}>Gallery</Text>
        </Pressable>
        <PressScale
          onPress={onCamera}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Take the photo"
          accessibilityState={{ busy }}
          style={[styles.shutter, busy && styles.busy]}
        >
          <View style={styles.shutterFill} />
        </PressScale>
        <View style={styles.side} />
      </View>
    </View>
  );
}

function Corner({ d, style }: { d: string; style: object }) {
  return (
    <View pointerEvents="none" style={[styles.corner, style]}>
      <Svg width={34} height={34} viewBox="0 0 34 34">
        <Path d={d} fill="none" stroke={look.sun} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ink.snapBg,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  topTitle: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: '#fff',
  },
  pdf: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pdfText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: '#fff',
  },
  pressed: {
    opacity: 0.6,
  },
  frame: {
    flex: 1,
    marginHorizontal: 30,
    marginTop: 44,
    maxHeight: 480,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: 34,
    height: 34,
  },
  paper: {
    transform: [{ rotate: '-4deg' }],
    boxShadow: '0 18px 30px rgba(0,0,0,0.35)',
    borderRadius: 6,
  },
  hintRow: {
    marginTop: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
    minHeight: 34,
  },
  hint: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  hintText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: '#fff',
  },
  error: {
    alignSelf: 'stretch',
  },
  bottom: {
    marginTop: 'auto',
    paddingTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 34,
  },
  side: {
    width: 72,
    alignItems: 'center',
    gap: 6,
  },
  sideTile: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideText: {
    fontFamily: font.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: 'rgba(255,255,255,0.8)',
  },
  shutter: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  busy: {
    opacity: 0.5,
  },
  shutterFill: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: look.sun,
  },
});
