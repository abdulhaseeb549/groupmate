import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { PdfSource } from '../../../utils/pdfReader/reader';

/**
 * The host side of the reader's page view (utils/pdfReader/viewer.ts),
 * shared by the phone's web view (PdfPages.tsx) and the web preview's
 * iframe (PdfPages.web.tsx). Answers pdf.js's byte-range requests from the
 * book's file on the phone and turns the page's messages into props calls.
 */

/** Selected text and where it sits, in the page view's own coordinates (dp). */
export type PageSelection = { text: string; page: number; rect: { x: number; y: number; w: number; h: number } };

export type PdfPagesHandle = {
  goto: (page: number) => void;
  /** One page's text from the PDF's text layer ('' when it has none). */
  pageText: (page: number) => Promise<string>;
  clearSelection: () => void;
};

export type PdfPagesProps = {
  source: PdfSource;
  startPage: number;
  /** Room kept clear above the first page and below the last (the bars). */
  topPad: number;
  bottomPad: number;
  onOpened: (pages: number) => void;
  /** The first page is drawn. */
  onShown: () => void;
  onPage: (page: number) => void;
  onTap: () => void;
  onSelection: (selection: PageSelection | null) => void;
  onError: (code: string) => void;
};

const HEAD_BYTES = 65536;

export function useViewerHost(props: PdfPagesProps, post: (json: string) => void) {
  const latest = useRef(props);
  latest.current = props;
  const page = useRef(props.startPage);
  const pending = useRef(new Map<number, (text: string) => void>());
  const nextId = useRef(1);

  const send = useCallback((msg: object) => post(JSON.stringify(msg)), [post]);

  const receive = useCallback(
    (raw: string) => {
      let msg: any;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      const p = latest.current;
      switch (msg.type) {
        case 'ready': {
          // Also after the web view reloads (Android can drop it): open again where the student was.
          const src = p.source;
          src
            .read(0, Math.min(src.size, HEAD_BYTES))
            .then((head) =>
              send({ type: 'open', length: src.size, head, page: page.current, top: p.topPad, bottom: p.bottomPad })
            )
            .catch(() => latest.current.onError('failed'));
          break;
        }
        case 'range': {
          const src = p.source;
          const begin = Number(msg.begin);
          const end = Math.min(src.size, Number(msg.end));
          src
            .read(begin, end)
            .then((data) => send({ type: 'rangeData', begin, data }))
            .catch(() => latest.current.onError('failed'));
          break;
        }
        case 'opened':
          p.onOpened(Number(msg.pages) || 1);
          break;
        case 'shown':
          p.onShown();
          break;
        case 'page':
          page.current = Number(msg.n) || 1;
          p.onPage(page.current);
          break;
        case 'tap':
          p.onTap();
          break;
        case 'selection':
          p.onSelection(
            typeof msg.text === 'string' && msg.rect
              ? { text: msg.text, page: Number(msg.page) || page.current, rect: msg.rect }
              : null
          );
          break;
        case 'text': {
          const done = pending.current.get(msg.id);
          pending.current.delete(msg.id);
          done?.(typeof msg.text === 'string' ? msg.text : '');
          break;
        }
        case 'error':
          p.onError(String(msg.code ?? 'failed'));
          break;
        case 'perf':
          if (__DEV__) console.log('[reader] first page', msg);
          break;
      }
    },
    [send]
  );

  useEffect(() => {
    send({ type: 'pads', top: props.topPad, bottom: props.bottomPad });
  }, [send, props.topPad, props.bottomPad]);

  useEffect(() => {
    const waiting = pending.current;
    return () => {
      waiting.forEach((done) => done(''));
      waiting.clear();
    };
  }, []);

  const handle = useMemo<PdfPagesHandle>(
    () => ({
      goto: (n) => send({ type: 'goto', page: n }),
      pageText: (n) =>
        new Promise<string>((resolve) => {
          const id = nextId.current++;
          pending.current.set(id, resolve);
          send({ type: 'text', id, page: n });
          setTimeout(() => {
            if (!pending.current.has(id)) return;
            pending.current.delete(id);
            resolve('');
          }, 8000);
        }),
      clearSelection: () => send({ type: 'clear' }),
    }),
    [send]
  );

  return { receive, handle };
}
