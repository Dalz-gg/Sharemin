import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { mapEmbedUrl } from '@/lib/wishes';

/** Google マップの埋め込み（Web 用） */
export function MapEmbed({ query, height = 200 }: { query: string; height?: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.frame, { height, borderColor: theme.line, backgroundColor: theme.surfaceMuted }]}>
      <iframe
        title={`${query} の地図`}
        src={mapEmbedUrl(query)}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        style={{ border: 0, width: '100%', height: '100%' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: 1, overflow: 'hidden' },
});
