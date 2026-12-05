import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { VIEWER_HTML } from '../../../utils/pdfReader/viewer';
import { PdfPagesHandle, PdfPagesProps, useViewerHost } from './viewerHost';

/**
 * Web build of PdfPages: the same page view in an iframe, so the web
 * preview runs the real pdf.js reader (dev/packFixtures hands it a sample PDF).
 */
export const PdfPages = forwardRef<PdfPagesHandle, PdfPagesProps>(function PdfPages(props, ref) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const post = useCallback((json: string) => frame.current?.contentWindow?.postMessage(json, '*'), []);
  const { receive, handle } = useViewerHost(props, post);
  useImperativeHandle(ref, () => handle, [handle]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && typeof e.data === 'string') receive(e.data);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [receive]);

  return (
    <iframe
      ref={frame}
      srcDoc={VIEWER_HTML}
      title="Book pages"
      style={{ flex: 1, width: '100%', height: '100%', border: 0, display: 'block', background: '#E9E7E2' }}
    />
  );
});
