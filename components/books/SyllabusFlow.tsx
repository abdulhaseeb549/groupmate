import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { PressScale, Rise } from '../home/homeMotion';
import { ReadRun, useReadRuns } from '../../state/bookPages';
import { Book } from '../../state/books';
import { ParsedSyllabus, subjectInitials, syllabusApi } from '../../state/syllabus';
import { colors, look } from '../../theme';
import { pickStudyPdf } from '../../utils/pdfPicker';
import { pdfReader, readerErrorText } from '../../utils/pdfReader/reader';
import { pickStudyPhotos, StudyPhoto, takeStudyPhoto } from '../../utils/studyPhotos';
import { BottomBar, card, CircleButton, ErrorNote, font, Glyph, Label, PrimaryButton } from '../study/ui';
import { Art, ArtName, art, RowLine, TintSpinner, toneAt } from './bookArt';
import { StatusScrim } from '../StatusScrim';

/**
 * Board FSyllabus, step 3 of 3, and the two steps before it: pick how to
 * give the syllabus (photo, PDF or typed), let `read-study` read it, then
 * check the subjects and save with `save_syllabus`.
 */

type Props = {
  topInset: number;
  bottomInset: number;
  books: Book[];
  onBack: () => void;
  onSaved: () => void;
};

type Step = 'pick' | 'reading' | 'check';

/** Pages of a syllabus PDF read on the phone, and pictures sent (the function takes 8). */
const PDF_PAGES = 20;
const MAX_IMAGES = 8;

export function SyllabusFlow({ topInset, bottomInset, books, onBack, onSaved }: Props) {
  const [step, setStep] = useState<Step>('pick');
  const [photos, setPhotos] = useState<StudyPhoto[]>([]);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [parsed, setParsed] = useState<ParsedSyllabus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const stepNo = step === 'pick' ? 1 : step === 'reading' ? 2 : 3;

  async function read(input: { text?: string; images?: { page: number; data: string }[] }, name: string) {
    setError(null);
    setSourceName(name);
    setStep('reading');
    const out = await syllabusApi.read(input);
    if (!out.ok) {
      setError(out.error);
      setStep('pick');
      return;
    }
    setParsed(out.data);
    setStep('check');
  }

  async function snap() {
    setError(null);
    const { photo, error: e } = await takeStudyPhoto();
    if (e) setError(e);
    if (photo) setPhotos((p) => [...p, photo].slice(0, MAX_IMAGES));
  }

  async function gallery() {
    setError(null);
    const { photos: picked, error: e } = await pickStudyPhotos(MAX_IMAGES - photos.length);
    if (e) setError(e);
    if (picked.length) setPhotos((p) => [...p, ...picked].slice(0, MAX_IMAGES));
  }

  async function pdf() {
    setError(null);
    const { pdf: picked, error: e } = await pickStudyPdf();
    if (e) {
      setError(e);
      return;
    }
    if (!picked) return;
    setSourceName(picked.name);
    setStep('reading');
    try {
      const info = await pdfReader.open(picked.source);
      const out = await pdfReader.extract(1, Math.min(info.pages, PDF_PAGES), { maxScans: MAX_IMAGES, maxFigures: 0 });
      pdfReader.close();
      const typed = out.pages.map((p) => `[Page ${p.n}]\n${p.text}`).join('\n\n');
      if (!typed.trim() && out.scans.length === 0) {
        setError("Couldn't find anything to read in that PDF.");
        setStep('pick');
        return;
      }
      await read({ text: typed || undefined, images: out.scans.map((sc) => ({ page: sc.page, data: sc.data })) }, picked.name);
    } catch (err) {
      setError(readerErrorText(err));
      setStep('pick');
    }
  }

  async function save() {
    if (!parsed) return;
    setSaving(true);
    setError(null);
    const out = await syllabusApi.save(parsed);
    setSaving(false);
    if (!out.ok) {
      setError(out.error);
      return;
    }
    onSaved();
  }

  function back() {
    if (step === 'check') {
      setStep('pick');
      setParsed(null);
      return;
    }
    onBack();
  }

  return (
    <View style={s.flex}>
      <KeyboardAvoider style={s.flex}>
        <ScrollView
          contentContainerStyle={{ paddingTop: topInset + 20, paddingHorizontal: 20, paddingBottom: bottomInset + 130 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={art.topb}>
            <CircleButton onPress={back} label="Back" glyph="back" disabled={step === 'reading'} />
            <View style={s.steps} accessible accessibilityLabel={`Step ${stepNo} of 3`}>
              {[1, 2, 3].map((n) => (
                <View key={n} style={[s.stepBar, { backgroundColor: n <= stepNo ? look.navy : look.hairline }]} />
              ))}
            </View>
            <Text style={s.stepText}>{stepNo} of 3</Text>
          </View>
          <Text style={[art.title, { marginTop: 16 }]} accessibilityRole="header">
            Your syllabus
          </Text>

          {error ? <ErrorNote text={error} style={{ marginTop: 16 }} /> : null}

          {step === 'pick' ? (
            <PickStep
              photos={photos}
              onRemovePhoto={(i) => setPhotos((p) => p.filter((_, k) => k !== i))}
              typing={typing}
              text={text}
              onChangeText={setText}
              onSnap={snap}
              onGallery={gallery}
              onPdf={pdf}
              onType={() => setTyping(true)}
            />
          ) : step === 'reading' ? (
            <Rise>
              <View style={[s.navy, { marginTop: 16 }]}>
                <View style={s.navyIcon}>
                  <TintSpinner size={22} color={look.sun} />
                </View>
                <View style={s.navyText}>
                  <Text style={[art.eyebrow, { color: look.sun }]} numberOfLines={1}>
                    {sourceName.toUpperCase()}
                  </Text>
                  <Text style={s.navyBig}>Reading</Text>
                </View>
              </View>
            </Rise>
          ) : parsed ? (
            <CheckStep parsed={parsed} sourceName={sourceName} books={books} />
          ) : null}
        </ScrollView>
      </KeyboardAvoider>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />

      {step === 'pick' && (photos.length > 0 || (typing && text.trim().length >= 40)) ? (
        <BottomBar bottomInset={bottomInset}>
          <PrimaryButton
            label="Read it"
            onPress={() =>
              photos.length > 0
                ? read({ images: photos.map((p, i) => ({ page: i + 1, data: p.base64 })) }, `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`)
                : read({ text: text.trim() }, 'Typed')
            }
            trailing={<Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} />}
            style={s.flex}
          />
        </BottomBar>
      ) : step === 'check' ? (
        <BottomBar bottomInset={bottomInset}>
          <PrimaryButton
            label="Looks right"
            onPress={save}
            loading={saving}
            trailing={<Glyph name="arrowRight" size={20} color="#FFFFFF" strokeWidth={2.4} />}
            style={s.flex}
          />
        </BottomBar>
      ) : null}
    </View>
  );
}

function PickStep({
  photos,
  onRemovePhoto,
  typing,
  text,
  onChangeText,
  onSnap,
  onGallery,
  onPdf,
  onType,
}: {
  photos: StudyPhoto[];
  onRemovePhoto: (i: number) => void;
  typing: boolean;
  text: string;
  onChangeText: (t: string) => void;
  onSnap: () => void;
  onGallery: () => void;
  onPdf: () => void;
  onType: () => void;
}) {
  const options: { art: ArtName; label: string; onPress: () => void; tone: number }[] = [
    { art: 'camera', label: 'Take a photo', onPress: onSnap, tone: 3 },
    { art: 'image', label: 'From your photos', onPress: onGallery, tone: 2 },
    { art: 'file', label: 'Pick a PDF', onPress: onPdf, tone: 0 },
    { art: 'type', label: 'Type it', onPress: onType, tone: 1 },
  ];
  return (
    <Rise>
      {photos.length > 0 ? (
        <>
          <Label right={<Text style={s.labRight}>{photos.length} pages</Text>}>Your photos</Label>
          <View style={s.thumbs}>
            {photos.map((p, i) => (
              <PressScale
                key={p.uri + i}
                onPress={() => onRemovePhoto(i)}
                accessibilityRole="button"
                accessibilityLabel={`Remove page ${i + 1}`}
                style={[s.thumb, { transform: [{ rotate: `${[-3, 2, -1][i % 3]}deg` }] }]}
              >
                <Image source={{ uri: p.uri }} style={s.thumbImg} />
              </PressScale>
            ))}
          </View>
        </>
      ) : null}
      <View style={[card, s.options, { marginTop: 16 }]}>
        {options.map((o, i) => {
          const tone = toneAt(o.tone);
          return (
            <PressScale key={o.label} onPress={o.onPress} accessibilityRole="button" to={0.98}>
              <View style={art.row}>
                {i === 0 ? null : <RowLine />}
                <View style={[s.optIcon, { backgroundColor: tone.bg }]}>
                  <Art name={o.art} size={21} color={tone.ink} />
                </View>
                <Text style={[art.rowTitle, s.flex]}>{o.label}</Text>
                <Glyph name="chevronRight" size={16} color="#ABA7B6" strokeWidth={2.2} />
              </View>
            </PressScale>
          );
        })}
      </View>
      {typing ? (
        <TextInput
          value={text}
          onChangeText={onChangeText}
          placeholder="Unit 1: …"
          placeholderTextColor={look.soft}
          multiline
          autoFocus
          style={[card, s.input]}
          accessibilityLabel="Your syllabus, typed"
        />
      ) : null}
    </Rise>
  );
}

function CheckStep({ parsed, sourceName, books }: { parsed: ParsedSyllabus; sourceName: string; books: Book[] }) {
  const units = parsed.subjects.reduce((n, x) => n + x.units.length, 0);
  const runs = useReadRuns();
  const statuses = parsed.subjects.map((x) => bookChip(x.existingSubjectId, books, runs));
  const withBook = statuses.filter((c) => c.kind !== 'add').length;
  return (
    <>
      <Rise delay={60}>
        <View style={[s.navy, { marginTop: 16 }]}>
          <View style={s.navyIcon}>
            <Art name="file" size={23} color={look.sun} />
          </View>
          <View style={s.navyText}>
            <Text style={[art.eyebrow, { color: look.sun }]} numberOfLines={1}>
              {sourceName.toUpperCase()}
            </Text>
            <Text style={s.navyBig}>
              {parsed.subjects.length} {parsed.subjects.length === 1 ? 'subject' : 'subjects'} · {units} units
            </Text>
          </View>
        </View>
      </Rise>
      <Label
        right={
          <Text style={s.labRight}>
            {withBook} of {parsed.subjects.length} have a book
          </Text>
        }
      >
        Subjects
      </Label>
      <Rise delay={120}>
        <View style={[card, s.options]}>
          {parsed.subjects.map((x, i) => {
            const tone = toneAt(i);
            const chip = statuses[i];
            return (
              <View key={x.name + i} style={[art.row, { minHeight: 68 }]}>
                {i === 0 ? null : <RowLine />}
                <View style={[s.tile, { backgroundColor: tone.bg }]}>
                  <Text style={[s.tileText, { color: tone.ink }]}>{subjectInitials(x.name, x.code)}</Text>
                </View>
                <View style={s.rowText}>
                  <Text style={art.rowTitle} numberOfLines={1}>
                    {x.name}
                  </Text>
                  <Text style={art.sub}>
                    {x.units.length} {x.units.length === 1 ? 'unit' : 'units'}
                  </Text>
                </View>
                <BookChip chip={chip} />
              </View>
            );
          })}
        </View>
      </Rise>
    </>
  );
}

type ChipKind = { kind: 'book' | 'notes' | 'reading' | 'add' };

function bookChip(subjectId: string | null, books: Book[], runs: ReadonlyMap<string, ReadRun>): ChipKind {
  const mine = subjectId ? books.filter((b) => b.subjectId === subjectId) : [];
  if (mine.length === 0) return { kind: 'add' };
  if (mine.some((b) => b.status === 'ready' && b.kind !== 'notes')) return { kind: 'book' };
  if (mine.some((b) => runs.get(b.id)?.running)) return { kind: 'reading' };
  if (mine.some((b) => b.kind === 'notes')) return { kind: 'notes' };
  return { kind: 'book' };
}

function BookChip({ chip }: { chip: ChipKind }) {
  if (chip.kind === 'add') {
    return (
      <View style={[s.chip, { backgroundColor: colors.yellowSoft }]}>
        <Text style={[s.chipText, { color: colors.yellowText }]}>Add a book</Text>
      </View>
    );
  }
  if (chip.kind === 'reading') {
    return (
      <View style={[s.chip, { backgroundColor: look.sky }]}>
        <TintSpinner size={11} color={look.skyInk} />
        <Text style={[s.chipText, { color: look.skyInk }]}>Reading</Text>
      </View>
    );
  }
  return (
    <View style={[s.chip, { backgroundColor: look.mintPale }]}>
      <Glyph name="check" size={10} color={look.mintInk} strokeWidth={3.6} />
      <Text style={[s.chipText, { color: look.mintInk }]}>{chip.kind === 'notes' ? 'Notes' : 'Book'}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  steps: { flex: 1, flexDirection: 'row', gap: 5, marginHorizontal: 14 },
  stepBar: { flex: 1, height: 6, borderRadius: 3 },
  stepText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  navy: {
    minHeight: 84,
    borderRadius: 24,
    backgroundColor: look.navy,
    paddingLeft: 14,
    paddingRight: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  navyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navyText: { flex: 1, gap: 1 },
  navyBig: {
    fontFamily: font.semiBold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: '#FFFFFF',
  },
  labRight: { fontFamily: font.regular, fontSize: 13, lineHeight: 17, color: colors.muted },
  options: { overflow: 'hidden' },
  optIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontFamily: font.medium, fontSize: 13, lineHeight: 17 },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  chip: {
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingVertical: 4, paddingHorizontal: 2 },
  thumb: {
    width: 76,
    height: 98,
    borderRadius: 14,
    overflow: 'hidden',
    boxShadow: '0 8px 16px rgba(28,22,51,0.12)',
  },
  thumbImg: { width: 76, height: 98 },
  input: {
    marginTop: 14,
    minHeight: 180,
    padding: 16,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
    textAlignVertical: 'top',
  },
});

