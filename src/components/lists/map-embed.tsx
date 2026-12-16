import { Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { mapEmbedUrl } from '@/lib/wishes';

type ShouldStartLoadRequest = WebViewNavigation & { isTopFrame?: boolean };

/**
 * 地図の中での移動を、この枠の中で続けてよいか
 * ・埋め込みの地図そのもの（転送も含む）や、地図の部品の読み込み → そのまま
 * ・「拡大地図を表示」などを押したとき → 地図アプリ・ブラウザで開いて、枠の中は変えない
 */
function allowInFrame(request: ShouldStartLoadRequest): boolean {
  const url = request.url;
  if (/^(about|data|blob):/.test(url)) return true;
  if (request.isTopFrame === false) return true;
  if (url.includes('output=embed') || url.includes('/maps/embed')) return true;
  // Google の同意画面などへの転送は、そのまま
  if (/^https:\/\/consent\.google\./.test(url)) return true;
  // iPhone では、押したとき以外の移動（転送など）はそのまま
  if (request.navigationType !== undefined && request.navigationType !== 'click') return true;
  Linking.openURL(url).catch(() => undefined);
  return false;
}

/** Google マップの埋め込み（iPhone・Android 用。Web 用は map-embed.web.tsx） */
export function MapEmbed({ query, height = 220 }: { query: string; height?: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.frame, { height, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}>
      <WebView
        source={{ uri: mapEmbedUrl(query) }}
        style={styles.web}
        originWhitelist={['https://*', 'about:*', 'data:*', 'blob:*']}
        setSupportMultipleWindows={false}
        nestedScrollEnabled
        javaScriptEnabled
        domStorageEnabled
        onShouldStartLoadWithRequest={allowInFrame}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: Radius.medium, borderWidth: 1, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
