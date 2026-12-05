import { useMemo, useState } from 'react';
import { BriefReviewPage } from '../components/BriefReview';
import { BriefInput } from '../components/start/BriefInput';
import { BriefAttachment, commitExtractedProject, ExtractedProjectData, parseBrief } from '../state/briefParsing';
import { useNavigation } from '../state/NavigationProvider';
import { useProjectLoader } from '../state/ProjectRepository';
import { captureBriefPhoto } from '../utils/briefCamera';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { pickPdf } from '../utils/pdfPicker';

const MIN_LENGTH = 40;
type Phase = 'input' | 'loading' | 'review' | 'committing';

/** Boards NNewProject (input) and NBrief (what was found). */
export function NewProjectScreen() {
  const { closeNewProject } = useNavigation();
  // The loader, not useProject(): a student with no project yet starts
  // their first one from here too.
  const { refetch } = useProjectLoader();

  const [phase, setPhase] = useState<Phase>('input');
  const [briefText, setBriefText] = useState('');
  const [briefFile, setBriefFile] = useState<BriefAttachment | null>(null);
  const [extracted, setExtracted] = useState<ExtractedProjectData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = useMemo(() => new Date(), []);

  const canSubmit = briefText.trim().length >= MIN_LENGTH || briefFile !== null;
  const busy = phase === 'loading' || phase === 'committing';
  const reviewing = (phase === 'review' || phase === 'committing') && extracted !== null;

  useHardwareBackHandler(closeNewProject, !busy);

  async function attachPdf() {
    const { file, error: pickError } = await pickPdf();
    if (pickError) {
      setError(pickError);
      return;
    }
    if (!file) return;
    setError(null);
    setBriefFile(file);
  }

  async function attachPhoto() {
    const { file, error: captureError } = await captureBriefPhoto();
    if (captureError) {
      setError(captureError);
      return;
    }
    if (!file) return;
    setError(null);
    setBriefFile(file);
  }

  async function readBrief() {
    setPhase('loading');
    setError(null);
    const result = await parseBrief({
      briefText: briefText.trim() || undefined,
      briefFile: briefFile ?? undefined,
    });
    if (result.error) {
      setError(result.error);
      setPhase('input');
      return;
    }
    setExtracted(result.extracted);
    setPhase('review');
  }

  // No confirmation step: this adds a project alongside the ones you
  // already have, so there is nothing to lose by going ahead.
  async function commit() {
    if (!extracted) return;
    setPhase('committing');
    const result = await commitExtractedProject(extracted);
    if (result.error) {
      setError(result.error);
      setPhase('review');
      return;
    }
    refetch();
    closeNewProject();
  }

  function startOver() {
    setExtracted(null);
    setError(null);
    setBriefFile(null);
    setPhase('input');
  }

  if (reviewing && extracted) {
    return (
      <BriefReviewPage
        extracted={extracted}
        today={today}
        error={error}
        committing={phase === 'committing'}
        onStartOver={startOver}
        onBuildPlan={commit}
        onBack={busy ? () => {} : closeNewProject}
        backLabel="Cancel"
      />
    );
  }

  return (
    <BriefInput
      closeIcon="close"
      closeLabel="Cancel"
      onClose={busy ? () => {} : closeNewProject}
      closeDisabled={busy}
      text={briefText}
      onChangeText={setBriefText}
      file={briefFile}
      onRemoveFile={() => setBriefFile(null)}
      onAttachPdf={attachPdf}
      onAttachPhoto={attachPhoto}
      error={error}
      loading={phase === 'loading'}
      canSubmit={canSubmit}
      onRead={readBrief}
    />
  );
}
