import { Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { mapEmbedUrl } from '@/lib/wishes';

type ShouldStartLoadRequest = WebViewNavigation & { isTopFrame?: boolean };

/** 枠の中の小さなページの元になる URL（Google の地図が「埋め込み」と分かるように） */
const BASE_URL = 'https://www.google.com/';

/**
 * Google マップの埋め込みは「iframe の中」でしか表示できないので、
 * iframe を 1 つだけ置いた小さなページを作って表示する
 */
function mapHtml(query: string): string {
  const src = mapEmbedUrl(query).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body{margin:0;padding:0;height:100%;background:transparent}iframe{border:0;width:100%;height:100%;display:block}</style>
</head><body><iframe src="${src}" loading="eager" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></body></html>`;
}

/**
 * 地図の中での移動を、この枠の中で続けてよいか
 * ・最初のページと、iframe の中の地図の読み込み → そのまま
 * ・「拡大地図を表示」などで画面全体が移動しようとしたとき → 地図アプリ・ブラウザで開く
 */
function allowInFrame(request: ShouldStartLoadRequest): boolean {
  const url = request.url;
  if (/^(about|data|blob):/.test(url)) return true;
  if (url === BASE_URL) return true;
  if (request.isTopFrame === false) return true;
  Linking.openURL(url).catch(() => undefined);
  return false;
}

/** Google マップの埋め込み（iPhone・Android 用。Web 用は map-embed.web.tsx） */
export function MapEmbed({ query, height = 220 }: { query: string; height?: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.frame, { height, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}>
      <WebView
        source={{ html: mapHtml(query), baseUrl: BASE_URL }}
        style={styles.web}
        originWhitelist={['*']}
        setSupportMultipleWindows={false}
        nestedScrollEnabled
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        onShouldStartLoadWithRequest={allowInFrame}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: Radius.medium, borderWidth: 1, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
