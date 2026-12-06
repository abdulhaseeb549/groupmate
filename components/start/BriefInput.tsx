import { useRef } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Rect } from 'react-native-svg';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { PressScale } from '../home/homeMotion';
import { Decor, Float, Pop, Rise, Sparkle, Twinkle, useReduceMotion } from '../intro/motion';
import { Halo } from '../intro/WelcomeScenes';
import { ActionButton, CircleButton, ErrorNote, font, startCard, StartGlyph, startTint, TickNote } from './parts';
import { colors, look } from '../../theme';

type AttachedFile = { filename: string; mimeType?: string };

type Props = {
  /** Top-left button: a cross when this closes a sheet-like page, a back chevron inside a flow. */
  closeIcon: 'close' | 'back';
  closeLabel: string;
  onClose: () => void;
  closeDisabled?: boolean;
  text: string;
  onChangeText: (text: string) => void;
  /** The attached brief (a PDF, or a photo of the page). */
  file: AttachedFile | null;
  onRemoveFile: () => void;
  onAttachPdf: () => void;
  onAttachPhoto?: () => void;
  /** Create-first-project only: an optional syllabus PDF for general context. */
  syllabus?: { file: AttachedFile | null; onAttach: () => void; onRemove: () => void };
  error: string | null;
  loading: boolean;
  canSubmit: boolean;
  onRead: () => void;
};

/** True for a camera photo (it carries an image mime type) rather than a PDF. */
export function isPhotoFile(file: AttachedFile | null): boolean {
  if (!file) return false;
  return /^image\//.test(file.mimeType ?? '') || /\.(jpe?g|png|heic|webp)$/i.test(file.filename);
}

/**
 * NNewProject board: a periwinkle top with the floating brief card and the
 * headline, then a cream sheet with the paste box, the PDF and Photo tiles,
 * and "Read my brief" pinned to the bottom.
 */
export function BriefInput({
  closeIcon,
  closeLabel,
  onClose,
  closeDisabled,
  text,
  onChangeText,
  file,
  onRemoveFile,
  onAttachPdf,
  onAttachPhoto,
  syllabus,
  error,
  loading,
  canSubmit,
  onRead,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // The board is drawn for a status bar that fits in its first 20 points.
  const topExtra = Math.max(0, insets.top - 20);
  const photo = isPhotoFile(file);

  return (
    <KeyboardAvoider style={styles.screen}>
      <StatusBar style="light" />
      {/* Above the fold the page is periwinkle, so an overscroll never shows cream over the top. */}
      <View style={styles.upperFill} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 26 + 56 + 24 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* .n-hero: 348 high, padding 20 20 70. */}
        <View style={[styles.hero, { height: 348 + topExtra, paddingTop: 20 + topExtra }]}>
          <Decor style={StyleSheet.absoluteFill}>
            <Halo size={300} inner={90} opacities={[0.07, 0.07]} style={{ right: -110, top: -100 }} />
          </Decor>
          <View style={styles.topBar}>
            <CircleButton tone="glass" icon={closeIcon} label={closeLabel} onPress={onClose} disabled={closeDisabled} />
          </View>
          <Decor style={StyleSheet.absoluteFill}>
            <Float style={[styles.docSpot, { top: 60 + topExtra }]}>
              <Pop rotate={8} style={styles.docCard}>
                <BriefCardArt />
              </Pop>
            </Float>
            <Twinkle x={width - 190} y={80 + topExtra} size={22} fill={look.sun} />
            <Twinkle x={width - 60} y={250 + topExtra} size={14} fill="#FFFFFF" delay={800} />
          </Decor>
          <Rise style={styles.headWrap}>
            <Text style={styles.h1} accessibilityRole="header">
              {"Drop the brief.\nI'll read it."}
            </Text>
          </Rise>
        </View>

        {/* .n-body: cream, 32 top corners, 38 over the hero. */}
        <View style={styles.body}>
          <Rise delay={120}>
            <PasteBox value={text} onChangeText={onChangeText} editable={!loading} />

            {file ? (
              <AttachedRow file={file} photo={photo} onRemove={onRemoveFile} disabled={loading} />
            ) : (
              <View style={styles.tiles}>
                <AttachTile kind="pdf" onPress={onAttachPdf} disabled={loading} />
                {onAttachPhoto ? <AttachTile kind="photo" onPress={onAttachPhoto} disabled={loading} /> : null}
              </View>
            )}

            {syllabus ? <SyllabusRow {...syllabus} disabled={loading} /> : null}

            {error ? <ErrorNote style={styles.error}>{error}</ErrorNote> : null}

            <TickNote style={styles.tick}>You check the plan before anything changes</TickNote>
          </Rise>
        </View>
      </ScrollView>

      {/* .a-bottom: 20 in from the sides, 26 up. */}
      <Rise delay={200} style={[styles.dock, { bottom: 26 + insets.bottom }]}>
        <ActionButton
          label={loading ? 'Reading your brief…' : 'Read my brief'}
          onPress={onRead}
          loading={loading}
          disabled={!canSubmit}
          leading={<Sparkle size={18} fill={look.sun} />}
        />
      </Rise>
    </KeyboardAvoider>
  );
}

/** The white brief card in the hero: a navy title bar and six lines, one sun, one mint. */
function BriefCardArt() {
  return (
    <Svg width={112} height={140} viewBox="0 0 112 140">
      <Rect width={112} height={140} rx={12} fill="#FFFFFF" />
      <Rect x={14} y={16} width={52} height={9} rx={4.5} fill={look.navy} />
      <Rect x={14} y={36} width={84} height={6} rx={3} fill="#E4E1EC" />
      <Rect x={14} y={50} width={76} height={6} rx={3} fill="#E4E1EC" />
      <Rect x={14} y={64} width={84} height={6} rx={3} fill={look.sun} />
      <Rect x={14} y={78} width={60} height={6} rx={3} fill="#E4E1EC" />
      <Rect x={14} y={92} width={80} height={6} rx={3} fill="#BFE9D3" />
      <Rect x={14} y={106} width={48} height={6} rx={3} fill="#E4E1EC" />
    </Svg>
  );
}

/** .n-ta: 150 high, #F1EFF5, radius 20. While typing it turns white inside a 2px purple ring. */
function PasteBox({
  value,
  onChangeText,
  editable,
}: {
  value: string;
  onChangeText: (text: string) => void;
  editable: boolean;
}) {
  const reduce = useReduceMotion();
  const focus = useRef(new Animated.Value(0)).current;

  function fadeTo(to: number) {
    if (reduce) {
      focus.setValue(to);
      return;
    }
    Animated.timing(focus, { toValue: to, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }

  return (
    <View style={styles.paste}>
      <Animated.View pointerEvents="none" style={[styles.pasteFocus, { opacity: focus }]} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Paste the assignment text…"
        placeholderTextColor={look.soft}
        selectionColor={colors.purple}
        multiline
        textAlignVertical="top"
        editable={editable}
        onFocus={() => fadeTo(1)}
        onBlur={() => fadeTo(0)}
        accessibilityLabel="Assignment text"
        style={styles.pasteInput}
      />
    </View>
  );
}

const TILE = {
  pdf: { label: 'PDF', a11y: 'Attach a PDF', bg: startTint.pdfBg, ink: startTint.pdfInk, glyph: 'file' as const },
  photo: { label: 'Photo', a11y: 'Take a photo', bg: look.butter, ink: startTint.photoInk, glyph: 'camera' as const },
};

/** .atile: 100 high, 24 round, a white 40 icon tile at the top and the word at the bottom. */
function AttachTile({ kind, onPress, disabled }: { kind: 'pdf' | 'photo'; onPress: () => void; disabled?: boolean }) {
  const t = TILE[kind];
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t.a11y}
      containerStyle={styles.tileHit}
      style={[styles.tile, { backgroundColor: t.bg }]}
    >
      <View style={styles.tileIcon}>
        <StartGlyph name={t.glyph} size={19.2} color={t.ink} />
      </View>
      <Text style={styles.tileLabel}>{t.label}</Text>
    </PressScale>
  );
}

/** Once a file is attached it takes the tiles' place, in its tile's colour, with a way to remove it. */
function AttachedRow({
  file,
  photo,
  onRemove,
  disabled,
}: {
  file: AttachedFile;
  photo: boolean;
  onRemove: () => void;
  disabled?: boolean;
}) {
  const t = TILE[photo ? 'photo' : 'pdf'];
  return (
    <View style={[styles.attached, { backgroundColor: t.bg }]}>
      <View style={styles.tileIcon}>
        <StartGlyph name={t.glyph} size={19.2} color={t.ink} />
      </View>
      <View style={styles.flexText}>
        <Text style={styles.fileName} numberOfLines={1}>
          {file.filename}
        </Text>
        <Text style={styles.fileKind}>{t.label}</Text>
      </View>
      <RemoveButton label="Remove file" onPress={onRemove} disabled={disabled} />
    </View>
  );
}

/** A quiet row for the optional syllabus PDF (create-first-project only). */
function SyllabusRow({
  file,
  onAttach,
  onRemove,
  disabled,
}: {
  file: AttachedFile | null;
  onAttach: () => void;
  onRemove: () => void;
  disabled?: boolean;
}) {
  const inner = (
    <>
      <View style={styles.syllabusIcon}>
        <StartGlyph name="file" size={17} color={colors.muted} />
      </View>
      <Text style={[styles.fileName, styles.flexText]} numberOfLines={1}>
        {file ? file.filename : 'Add syllabus'}
      </Text>
      {file ? (
        <RemoveButton label="Remove syllabus" onPress={onRemove} disabled={disabled} onCard />
      ) : (
        <Text style={styles.fileKind}>Optional</Text>
      )}
    </>
  );
  if (file) return <View style={[startCard, styles.syllabus]}>{inner}</View>;
  return (
    <PressScale
      onPress={onAttach}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Add syllabus, optional"
      style={[startCard, styles.syllabus]}
    >
      {inner}
    </PressScale>
  );
}

function RemoveButton({
  label,
  onPress,
  disabled,
  onCard,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** On a white card the round button needs the field grey to show. */
  onCard?: boolean;
}) {
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={[styles.remove, onCard && styles.removeOnCard]}
    >
      <StartGlyph name="close" size={14} strokeWidth={2.4} color={colors.muted} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  upperFill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: '50%',
    backgroundColor: look.periwinkle,
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    backgroundColor: look.periwinkle,
    paddingHorizontal: 20,
    overflow: 'hidden',
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  docSpot: {
    position: 'absolute',
    right: 26,
  },
  // filter: drop-shadow(0 16px 24px rgba(30,34,87,.3))
  docCard: {
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 16px 24px rgba(30,34,87,0.3)',
  },
  headWrap: {
    marginTop: 140,
  },
  // .e-h at 40/42.
  h1: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: '#FFFFFF',
  },
  body: {
    flexGrow: 1,
    marginTop: -38,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  paste: {
    height: 150,
    borderRadius: 20,
    backgroundColor: look.field,
  },
  pasteFocus: {
    position: 'absolute',
    // Behind the icon and the text: on web a positioned layer would paint over them.
    zIndex: -1,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 2px #6C4CE8, 0 10px 22px rgba(108,76,232,0.14)',
  },
  pasteInput: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontFamily: font.regular,
    fontSize: 15.5,
    lineHeight: 22,
    color: colors.ink,
    outlineWidth: 0,
  },
  tiles: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  tileHit: {
    flex: 1,
  },
  tile: {
    height: 100,
    borderRadius: 24,
    padding: 14,
    justifyContent: 'space-between',
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  attached: {
    marginTop: 12,
    minHeight: 72,
    borderRadius: 24,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flexText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  fileName: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  fileKind: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  remove: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeOnCard: {
    backgroundColor: look.field,
  },
  syllabus: {
    marginTop: 12,
    minHeight: 56,
    borderRadius: 20,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  syllabusIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: look.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    marginTop: 12,
  },
  tick: {
    marginTop: 16,
  },
  dock: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
});
