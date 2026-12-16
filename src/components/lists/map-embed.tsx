import { Linking, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { mapEmbedUrl } from '@/lib/wishes';

/** Google マップの埋め込み（iPhone・Android 用。Web 用は map-embed.web.tsx） */
export function MapEmbed({ query, height = 200 }: { query: string; height?: number }) {
  const theme = useTheme();
  const url = mapEmbedUrl(query);
  return (
    <View style={[styles.frame, { height, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}>
      <WebView
        source={{ uri: url }}
        style={styles.web}
        setSupportMultipleWindows={false}
        // 地図の中のリンク（「大きな地図で見る」など）は、ブラウザや地図アプリで開く
        onShouldStartLoadWithRequest={(request) => {
          if (request.url === url || request.isTopFrame === false || request.url.startsWith('about:')) return true;
          if (request.url.startsWith('https://maps.google.com/maps?') && request.url.includes('output=embed')) return true;
          Linking.openURL(request.url).catch(() => undefined);
          return false;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: Radius.medium, borderWidth: 1, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
