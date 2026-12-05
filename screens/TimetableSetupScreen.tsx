import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { PdfReaderHost } from '../components/study/PdfReaderHost';
import { SnapView } from '../components/timetable/SnapView';
import { ReadingView, ReadState } from '../components/timetable/ReadingView';
import { WeekView } from '../components/timetable/WeekView';
import { ReadyView } from '../components/timetable/ReadyView';
import { parseTimetable, saveTimetable, TtImage, Week } from '../state/timetable';
import { getTimetablePhoto } from '../utils/timetablePhoto';
import { pickStudyPdf } from '../utils/pdfPicker';
import { pdfReader, readerErrorText } from '../utils/pdfReader/reader';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { colors } from '../theme';

type Step = 'snap' | 'read' | 'week' | 'ready';

type Props = {
  onClose: () => void;
  /** "Open my day" on AReady. */
  onDone: () => void;
};

/**
 * Timetable photo → checked week → saved (boards ASnap → ARead → AWeek →
 * AReady). Calls parse-timetable, lets the student answer its doubts and
 * fix any class, then save_timetable.
 */
export function TimetableSetupScreen({ onClose, onDone }: Props) {
  const [step, setStep] = useState<Step>('snap');
  const [busy, setBusy] = useState(false);
  const [snapError, setSnapError] = useState<string | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [read, setRead] = useState<ReadState>({ phase: 'reading' });
  const [week, setWeek] = useState<Week | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // The PDF reader's hidden web view, started only once a PDF is asked for.
  const [pdfHost, setPdfHost] = useState(false);
  // A newer attempt wins over an older one still in flight.
  const attempt = useRef(0);

  async function runParse(input: { images?: TtImage[]; text?: string }) {
    const mine = ++attempt.current;
    setRead({ phase: 'reading' });
    const res = await parseTimetable(input);
    if (mine !== attempt.current) return;
    if (!res.week) {
      setRead({ phase: 'error', message: res.error ?? 'Could not read that. Try another photo.' });
      return;
    }
    setWeek(res.week);
    setRead({ phase: 'done', week: res.week });
  }

  async function takePhoto(from: 'camera' | 'gallery') {
    setSnapError(null);
    setBusy(true);
    const { photo, error } = await getTimetablePhoto(from);
    setBusy(false);
    if (error) return setSnapError(error);
    if (!photo) return;
    setImageUri(photo.uri);
    setStep('read');
    runParse({ images: [{ base64: photo.base64, mimeType: photo.mimeType }] });
  }

  async function takePdf() {
    setSnapError(null);
    setBusy(true);
    setPdfHost(true);
    const { pdf, error } = await pickStudyPdf();
    if (error || !pdf) {
      setBusy(false);
      if (error) setSnapError(error);
      return;
    }
    setImageUri(null);
    setStep('read');
    setRead({ phase: 'reading' });
    const mine = ++attempt.current;
    try {
      const info = await pdfReader.open(pdf.source);
      const out = await pdfReader.extract(1, Math.min(3, info.pages), { maxScans: 3, maxFigures: 0 });
      if (mine !== attempt.current) return;
      const text = out.pages.map((p) => p.text).join('\n').trim();
      if (text.length >= 40) await runParse({ text });
      else if (out.scans.length) await runParse({ images: out.scans.map((s) => ({ base64: s.data, mimeType: 'image/jpeg' })) });
      else setRead({ phase: 'error', message: 'Nothing to read in that PDF. Try a photo.' });
    } catch (err) {
      if (mine === attempt.current) setRead({ phase: 'error', message: readerErrorText(err) });
    } finally {
      setBusy(false);
    }
  }

  function retake() {
    attempt.current++;
    setStep('snap');
    setRead({ phase: 'reading' });
  }

  async function save() {
    if (!week) return;
    setSaving(true);
    setSaveError(null);
    const { error } = await saveTimetable(week);
    setSaving(false);
    if (error) return setSaveError(error);
    setStep('ready');
  }

  const back = useCallback(() => {
    if (step === 'snap') onClose();
    else if (step === 'ready') onDone();
    else retake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, onClose, onDone]);
  useHardwareBackHandler(back);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {step === 'snap' ? (
        <SnapView onClose={onClose} onCamera={() => takePhoto('camera')} onGallery={() => takePhoto('gallery')} onPdf={takePdf} busy={busy} error={snapError} />
      ) : null}
      {step === 'read' ? (
        <ReadingView imageUri={imageUri} state={read} onClose={retake} onRetry={retake} onDone={() => setStep('week')} />
      ) : null}
      {step === 'week' && week ? (
        <WeekView week={week} onChange={setWeek} onBack={retake} onSave={save} saving={saving} error={saveError} />
      ) : null}
      {step === 'ready' && week ? <ReadyView summary={week.summary} onOpenDay={onDone} /> : null}
      {pdfHost && (step === 'snap' || step === 'read') ? <PdfReaderHost /> : null}
    </View>
  );
}
