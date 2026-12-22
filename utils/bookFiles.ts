import { Platform } from 'react-native';
import * as FS from 'expo-file-system/legacy';
import { fileSource } from './pdfPicker';
import type { PdfSource } from './pdfReader/reader';

/**
 * A book's own file, kept ON THE PHONE (6 Dec, the reader). The server
 * keeps only the text it read from each page (book_pages), never the PDF or
 * the photos, so reading a book needs the copy saved here when it was added:
 *
 *   <documentDirectory>/books/<bookId>/book.pdf      a PDF book
 *   <documentDirectory>/books/<bookId>/p<N>.jpg      a photo book, page N
 *
 * Books added before this have no copy: the reader asks for the PDF (or the
 * photos) again and saves them here. Web has no app storage: the reader
 * says to open the book on the phone.
 *
 * An object of functions so the preview (dev/packFixtures) can swap in its own.
 */

export type LocalBook =
  | { kind: 'pdf'; source: PdfSource; size: number }
  | { kind: 'photos'; uris: (string | null)[] };

const ROOT = FS.documentDirectory ? `${FS.documentDirectory}books/` : null;

function dirOf(bookId: string): string | null {
  // Book ids are uuids; anything else never becomes a path.
  if (!ROOT || !/^[0-9a-zA-Z-]{1,64}$/.test(bookId)) return null;
  return `${ROOT}${bookId}/`;
}

async function ensureDir(dir: string) {
  const info = await FS.getInfoAsync(dir);
  if (!info.exists) await FS.makeDirectoryAsync(dir, { intermediates: true });
}

export const bookFiles = {
  /** False on web: there is nowhere to keep a book. */
  supported: Platform.OS !== 'web' && ROOT !== null,

  /** The book's saved copy, or null when this phone has none. */
  async open(bookId: string, source: 'pdf' | 'photos', pageCount: number): Promise<LocalBook | null> {
    const dir = dirOf(bookId);
    if (!dir) return null;
    try {
      if (source === 'pdf') {
        const info = await FS.getInfoAsync(`${dir}book.pdf`);
        if (!info.exists || !('size' in info) || !info.size) return null;
        return { kind: 'pdf', source: fileSource(info.uri, info.size), size: info.size };
      }
      const dirInfo = await FS.getInfoAsync(dir);
      if (!dirInfo.exists) return null;
      const names = new Set(await FS.readDirectoryAsync(dir));
      const count = Math.max(1, pageCount);
      const uris = Array.from({ length: count }, (_, i) => (names.has(`p${i + 1}.jpg`) ? `${dir}p${i + 1}.jpg` : null));
      return uris.some(Boolean) ? { kind: 'photos', uris } : null;
    } catch {
      return null;
    }
  },

  /** Page `page`'s photo as JPEG base64, or null when this phone has none. */
  async photo(bookId: string, page: number): Promise<string | null> {
    const dir = dirOf(bookId);
    if (!dir) return null;
    try {
      const info = await FS.getInfoAsync(`${dir}p${page}.jpg`);
      if (!info.exists) return null;
      return await FS.readAsStringAsync(info.uri, { encoding: FS.EncodingType.Base64 });
    } catch {
      return null;
    }
  },

  /** Copies a picked PDF (the picker's cache copy) into the book's folder. */
  async savePdf(bookId: string, fromUri: string): Promise<boolean> {
    const dir = dirOf(bookId);
    if (!dir) return false;
    try {
      await ensureDir(dir);
      await FS.deleteAsync(`${dir}book.pdf`, { idempotent: true });
      await FS.copyAsync({ from: fromUri, to: `${dir}book.pdf` });
      return true;
    } catch {
      return false;
    }
  },

  /** Saves page photos (JPEG base64) as pages `firstPage`, `firstPage + 1`, … */
  async savePhotos(bookId: string, photos: { base64: string }[], firstPage = 1): Promise<boolean> {
    const dir = dirOf(bookId);
    if (!dir) return false;
    try {
      await ensureDir(dir);
      for (let i = 0; i < photos.length; i++) {
        await FS.writeAsStringAsync(`${dir}p${firstPage + i}.jpg`, photos[i].base64, { encoding: FS.EncodingType.Base64 });
      }
      return true;
    } catch {
      return false;
    }
  },

  /** Forgets the book's copy (the book was removed). */
  async remove(bookId: string): Promise<void> {
    const dir = dirOf(bookId);
    if (!dir) return;
    try {
      await FS.deleteAsync(dir, { idempotent: true });
    } catch {
      // nothing to remove
    }
  },
};
