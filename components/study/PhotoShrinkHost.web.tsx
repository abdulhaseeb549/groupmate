import { useEffect, useRef, useSyncExternalStore } from 'react';
import { SHRINK_HTML, shrinkHost } from '../../utils/photoShrink';

/** Web build of PhotoShrinkHost: the same page in a hidden iframe, so the web preview runs the real thing. */
export function PhotoShrinkHost() {
  const wanted = useSyncExternalStore(shrinkHost.subscribe, shrinkHost.wanted, shrinkHost.wanted);
  return wanted ? <Shrinker /> : null;
}

function Shrinker() {
  const ref = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source === ref.current?.contentWindow && typeof e.data === 'string') shrinkHost.receive(e.data);
    };
    window.addEventListener('message', onMessage);
    shrinkHost.attach((json) => ref.current?.contentWindow?.postMessage(json, '*'));
    return () => {
      window.removeEventListener('message', onMessage);
      shrinkHost.detach();
    };
  }, []);

  return (
    <iframe
      ref={ref}
      srcDoc={SHRINK_HTML}
      title="Photo size"
      aria-hidden
      tabIndex={-1}
      style={{ position: 'absolute', left: -10, top: -10, width: 1, height: 1, border: 0, opacity: 0, pointerEvents: 'none' }}
    />
  );
}
