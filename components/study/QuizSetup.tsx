import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoider } from '../KeyboardAvoider';
import { Rise } from '../home/homeMotion';
import { Difficulty } from '../../state/studyQuiz';
import { WRITTEN_COUNTS, WrittenKind } from '../../state/writtenQuiz';
import { PickedStudyPdf } from '../../utils/pdfPicker';
import { ReaderInfo } from '../../utils/pdfReader/reader';
import { colors, look } from '../../theme';
import { KindChips } from './KindChips';
import { PagePicker, PageRange } from './PagePicker';
import { BottomBar, card, CircleButton, ErrorNote, font, Glyph, Label, PrimaryButton, Seg, Sparkle } from './ui';
import { StatusScrim } from '../StatusScrim';

/**
 * Board NQuiz, "Make a quiz": where the questions come from (a PDF or
 * pasted notes), answer by choosing or writing, the level and how many.
 */

// Quick picks, plus "Custom" for any number in range. The range matches the
// generate-quiz Edge Function, which also caps how many quizzes a day one
// student can make, so a big quiz can't quietly burn the AI budget.
const COUNTS = [15, 35, 45] as const;
export const MIN_COUNT = 5;
export const MAX_COUNT = 50;
const CUSTOM = -1;
/** Books up to this long are read whole without asking which pages. */
const NO_PICKER_PAGES = 30;

export type PdfState = 'opening' | 'ready' | 'fallback' | 'failed';

/** "12.4 MB" */
function formatMb(bytes: number) {
  const mb = bytes / (1024 * 1024);
  return mb >= 0.1 ? `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB` : 'PDF';
}

export function stripPdf(name: string) {
  return name.replace(/\.pdf$/i, '');
}

type Props = {
  topInset: number;
  bottomInset: number;
  studyText: string;
  onChangeText: (v: string) => void;
  pdf: PickedStudyPdf | null;
  pdfState: PdfState;
  pdfInfo: ReaderInfo | null;
  pageRange: PageRange | null;
  onChangeRange: (r: PageRange | null) => void;
  pageLimit: number;
  onPickFile: () => void;
  onRemoveFile: () => void;
  difficulty: Difficulty;
  onChangeDifficulty: (d: Difficulty) => void;
  questionCount: number;
  onChangeQuestionCount: (n: number) => void;
  answerMode: 'choose' | 'write';
  onChangeAnswerMode: (m: 'choose' | 'write') => void;
  kinds: WrittenKind[];
  onChangeKinds: (k: WrittenKind[]) => void;
  writtenCount: number;
  onChangeWrittenCount: (n: number) => void;
  canSubmit: boolean;
  error: string | null;
  onBack: () => void;
  onGenerate: () => void;
};

export function QuizSetup({
  topInset,
  bottomInset,
  studyText,
  onChangeText,
  pdf,
  pdfState,
  pdfInfo,
  pageRange,
  onChangeRange,
  pageLimit,
  onPickFile,
  onRemoveFile,
  difficulty,
  onChangeDifficulty,
  questionCount,
  onChangeQuestionCount,
  answerMode,
  onChangeAnswerMode,
  kinds,
  onChangeKinds,
  writtenCount,
  onChangeWrittenCount,
  canSubmit,
  error,
  onBack,
  onGenerate,
}: Props) {
  // PDF first, as on the board; the Paste chip swaps the card for a text box.
  const [mode, setMode] = useState<'pdf' | 'notes'>(studyText ? 'notes' : 'pdf');
  const [custom, setCustom] = useState(!(COUNTS as readonly number[]).includes(questionCount));
  const [customText, setCustomText] = useState(String(questionCount));
  const customNumber = Number(customText);
  const customValid = !custom || (customNumber >= MIN_COUNT && customNumber <= MAX_COUNT);
  const count = answerMode === 'write' ? writtenCount : questionCount;

  const fileLine = !pdf
    ? ''
    : pdfState === 'opening'
      ? `${formatMb(pdf.size)} · Opening…`
      : pdfState === 'ready' && pdfInfo
        ? `${pdfInfo.pages} ${pdfInfo.pages === 1 ? 'page' : 'pages'} · ${formatMb(pdf.size)}`
        : formatMb(pdf.size);

  function pickMode(next: 'pdf' | 'notes') {
    if (next === mode) {
      if (next === 'pdf' && !pdf) onPickFile();
      return;
    }
    if (next === 'notes') {
      onRemoveFile();
      setMode('notes');
    } else {
      onChangeText('');
      setMode('pdf');
      onPickFile();
    }
  }

  return (
    <KeyboardAvoider style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topInset + 20, paddingBottom: 150 + bottomInset }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Rise>
          <View style={styles.topb}>
            <CircleButton onPress={onBack} label="Close" glyph="close" />
          </View>
          <Text style={styles.h1} accessibilityRole="header">
            Make questions
          </Text>
        </Rise>

        <Rise delay={40}>
          <Label
            right={
              mode === 'pdf' && pdf ? (
                <Pressable onPress={onPickFile} accessibilityRole="button" accessibilityLabel="Choose another PDF" hitSlop={12}>
                  <Text style={styles.change}>Change</Text>
                </Pressable>
              ) : undefined
            }
          >
            From
          </Label>

          {mode === 'pdf' ? (
            <Pressable
              onPress={pdf ? undefined : onPickFile}
              disabled={!!pdf}
              accessibilityRole={pdf ? 'summary' : 'button'}
              accessibilityLabel={pdf ? `${stripPdf(pdf.name)}, ${fileLine}` : 'Choose a PDF'}
              style={({ pressed }) => [styles.source, pressed && !pdf && styles.pressed]}
            >
              <Cover empty={!pdf} />
              <View style={styles.sourceText}>
                <Text style={styles.sourceTitle} numberOfLines={2}>
                  {pdf ? stripPdf(pdf.name) : 'Choose a PDF'}
                </Text>
                <Text style={styles.sourceSub}>{pdf ? fileLine : 'Any size, even a textbook'}</Text>
              </View>
              {pdf && pdfState === 'opening' ? <ActivityIndicator size="small" color={colors.muted} /> : null}
              {pdf ? null : <Glyph name="chevronRight" size={16} color="#ABA7B6" strokeWidth={2.2} />}
            </Pressable>
          ) : (
            <TextInput
              value={studyText}
              onChangeText={onChangeText}
              placeholder="Paste your notes"
              placeholderTextColor={look.soft}
              selectionColor={colors.purple}
              multiline
              textAlignVertical="top"
              accessibilityLabel="Your notes"
              style={styles.notes}
              autoFocus
            />
          )}

          <View style={styles.sources}>
            <SourceChip label="PDF" glyph="file" on={mode === 'pdf'} onPress={() => pickMode('pdf')} />
            <SourceChip label="Paste" glyph="text" on={mode === 'notes'} onPress={() => pickMode('notes')} />
          </View>
        </Rise>

        {pdf && pdfState === 'ready' && pdfInfo && pdfInfo.pages > NO_PICKER_PAGES ? (
          <Rise>
            <PagePicker
              pageCount={pdfInfo.pages}
              chapters={pdfInfo.outline}
              range={pageRange}
              onChange={onChangeRange}
              limit={pageLimit}
              scanned={pdfInfo.scanned}
            />
          </Rise>
        ) : null}

        <Rise delay={80}>
          <Label>Answer by</Label>
          <Seg<'choose' | 'write'>
            label="Answer by"
            value={answerMode}
            onChange={onChangeAnswerMode}
            options={[
              { value: 'choose', label: 'Choosing' },
              { value: 'write', label: 'Writing' },
            ]}
          />

          {answerMode === 'write' ? (
            <>
              <Label right={<Text style={styles.hint}>Pick any</Text>}>Questions like</Label>
              <KindChips value={kinds} onChange={onChangeKinds} />
              <Label>Questions</Label>
              <Seg<number>
                label="Number of questions"
                value={writtenCount}
                onChange={onChangeWrittenCount}
                options={WRITTEN_COUNTS.map((c) => ({ value: c as number, label: String(c) }))}
              />
            </>
          ) : (
            <>
              <Label>Level</Label>
              <Seg<Difficulty>
                label="Level"
                value={difficulty}
                onChange={onChangeDifficulty}
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'hard', label: 'Hard' },
                ]}
              />
              <Label>Questions</Label>
              <Seg<number>
                label="Number of questions"
                value={custom ? CUSTOM : questionCount}
                onChange={(v) => {
                  if (v === CUSTOM) {
                    setCustom(true);
                    setCustomText(String(questionCount));
                  } else {
                    setCustom(false);
                    onChangeQuestionCount(v);
                  }
                }}
                options={[...COUNTS.map((c) => ({ value: c as number, label: String(c) })), { value: CUSTOM, label: 'Custom' }]}
              />
              {custom ? (
                <Rise>
                  <View style={[styles.customField, !customValid && styles.customBad]}>
                    <TextInput
                      value={customText}
                      onChangeText={(v) => {
                        const digits = v.replace(/[^0-9]/g, '').slice(0, 2);
                        setCustomText(digits);
                        const n = Number(digits);
                        if (n >= MIN_COUNT && n <= MAX_COUNT) onChangeQuestionCount(n);
                      }}
                      keyboardType="number-pad"
                      maxLength={2}
                      autoFocus
                      selectionColor={colors.purple}
                      accessibilityLabel="Number of questions"
                      style={styles.customInput}
                    />
                    <Text style={[styles.hint, !customValid && { color: colors.redText }]}>
                      questions · {MIN_COUNT}–{MAX_COUNT}
                    </Text>
                  </View>
                </Rise>
              ) : null}
            </>
          )}
        </Rise>

        {error ? <ErrorNote text={error} style={styles.error} /> : null}
      </ScrollView>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />

      <BottomBar bottomInset={bottomInset}>
        <PrimaryButton
          label={`Make ${count} questions`}
          onPress={onGenerate}
          disabled={!canSubmit || (answerMode === 'choose' && !customValid)}
          leading={<Sparkle size={18} />}
          style={styles.flex}
        />
      </BottomBar>
    </KeyboardAvoider>
  );
}

function SourceChip({ label, glyph, on, onPress }: { label: string; glyph: 'file' | 'text'; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label === 'PDF' ? 'From a PDF' : 'Paste your notes'}
      style={({ pressed }) => [styles.sc, on && styles.scOn, pressed && styles.pressed]}
    >
      <Glyph name={glyph} size={15} color={on ? '#FFFFFF' : colors.ink} strokeWidth={1.9} />
      <Text style={[styles.scText, on && styles.scTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** `.b-cover`: the book cover beside the source, a darker spine on its left. */
function Cover({ empty }: { empty: boolean }) {
  return (
    <View style={[styles.cover, { backgroundColor: empty ? look.lavender : look.periwinkle }]}>
      <View style={styles.spine} />
      <View style={styles.coverGlyph}>
        <Glyph name={empty ? 'upload' : 'file'} size={empty ? 26 : 34} color={empty ? look.periwinkle : 'rgba(255,255,255,0.6)'} strokeWidth={1.6} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
  },
  topb: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  h1: {
    marginTop: 12,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  change: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.purple,
  },
  source: {
    ...card,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
  },
  sourceText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sourceTitle: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: 21,
    color: colors.ink,
  },
  sourceSub: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  cover: {
    width: 62,
    height: 80,
    borderTopLeftRadius: 5,
    borderBottomLeftRadius: 5,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
    overflow: 'hidden',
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
    right: 4,
    top: 6,
  },
  notes: {
    minHeight: 160,
    borderRadius: 20,
    backgroundColor: look.field,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontFamily: font.medium,
    fontSize: 15.5,
    lineHeight: 22,
    color: colors.ink,
  },
  sources: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  sc: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scOn: {
    backgroundColor: look.navy,
    boxShadow: '0 8px 16px rgba(30,34,87,0.22)',
  },
  scText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
  scTextOn: {
    color: '#FFFFFF',
  },
  hint: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  customField: {
    marginTop: 10,
    height: 60,
    borderRadius: 20,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  customBad: {
    boxShadow: `0 0 0 2px ${colors.red}`,
  },
  customInput: {
    width: 44,
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 24,
    color: colors.ink,
    padding: 0,
  },
  error: {
    marginTop: 22,
  },
});
