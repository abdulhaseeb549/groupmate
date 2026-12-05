import { forwardRef, useCallback, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { VIEWER_HTML } from '../../../utils/pdfReader/viewer';
import { PdfPagesHandle, PdfPagesProps, useViewerHost } from './viewerHost';

/**
 * A PDF book's pages, full screen: pdf.js in a web view (utils/pdfReader/
 * viewer.ts). `menuItems={[]}` empties the phone's own text-selection menu
 * (Copy, Share…); the reader draws Explain · Ask · Make questions instead.
 */
export const PdfPages = forwardRef<PdfPagesHandle, PdfPagesProps>(function PdfPages(props, ref) {
  const web = useRef<WebView>(null);
  const post = useCallback((json: string) => {
    web.current?.injectJavaScript(`window.__gmv && window.__gmv(${JSON.stringify(json)});true;`);
  }, []);
  const { receive, handle } = useViewerHost(props, post);
  useImperativeHandle(ref, () => handle, [handle]);

  return (
    <WebView
      ref={web}
      source={{ html: VIEWER_HTML, baseUrl: 'https://localhost/' }}
      originWhitelist={['*']}
      javaScriptEnabled
      onMessage={(e) => receive(e.nativeEvent.data)}
      menuItems={[]}
      setBuiltInZoomControls
      setDisplayZoomControls={false}
      textZoom={100}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      allowsLinkPreview={false}
      onRenderProcessGone={() => web.current?.reload()}
      onContentProcessDidTerminate={() => web.current?.reload()}
      style={styles.web}
      containerStyle={styles.web}
    />
  );
});

const styles = StyleSheet.create({
  web: {
    flex: 1,
    backgroundColor: '#E9E7E2',
  },
});
