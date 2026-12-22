import { useEffect, useRef, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { SHRINK_HTML, shrinkHost } from '../../utils/photoShrink';

/**
 * The hidden web view that makes page photos smaller (utils/photoShrink).
 * There only while a photo is waiting; it draws nothing the student sees.
 * 1x1 in a clipped box, like PdfReaderHost: opacity 0 crashes some web views.
 */
export function PhotoShrinkHost() {
  const wanted = useSyncExternalStore(shrinkHost.subscribe, shrinkHost.wanted, shrinkHost.wanted);
  return wanted ? <Shrinker /> : null;
}

function Shrinker() {
  const ref = useRef<WebView>(null);

  useEffect(() => {
    shrinkHost.attach((json) => {
      ref.current?.injectJavaScript(`window.__shrink && window.__shrink(${JSON.stringify(json)});true;`);
    });
    return () => shrinkHost.detach();
  }, []);

  return (
    <View style={styles.box} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <WebView
        ref={ref}
        source={{ html: SHRINK_HTML, baseUrl: 'https://localhost/' }}
        originWhitelist={['*']}
        javaScriptEnabled
        onMessage={(e) => shrinkHost.receive(e.nativeEvent.data)}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: -10, top: -10, width: 1, height: 1, overflow: 'hidden' },
  web: { width: 1, height: 1 },
});
