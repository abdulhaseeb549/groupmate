import { useSyncExternalStore } from 'react';
import type { PickedStudyPdf } from '../utils/pdfPicker';

/**
 * A PDF opened from another app ("Open with" CapBuddy, his 9 Dec ask).
 * components/OpenedPdfHost shows it in a reader; its buttons hand it on:
 * "Add to my books" (AddBook takes it, packRoutes addBook `opened`) or
 * "Make MCQs" (StudyScreen takes it into the questions setup). Kept here,
 * not in a route, because it carries functions (the file's reader source).
 */

export type OpenedPdf = {
  pdf: PickedStudyPdf;
  /** Where it was handed on; null while it is open in the reader. */
  goingTo: 'book' | 'study' | null;
};

let current: OpenedPdf | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export const openedPdf = {
  get: (): OpenedPdf | null => current,
  open(pdf: PickedStudyPdf) {
    current = { pdf, goingTo: null };
    emit();
  },
  handTo(goingTo: 'book' | 'study') {
    if (!current) return;
    current = { ...current, goingTo };
    emit();
  },
  /** The screen it went to took it (or it was closed). */
  clear() {
    current = null;
    emit();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useOpenedPdf(): OpenedPdf | null {
  return useSyncExternalStore(openedPdf.subscribe, openedPdf.get, openedPdf.get);
}
