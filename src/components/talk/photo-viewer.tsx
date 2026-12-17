import { Image } from 'expo-image';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui';
import { hardShadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** トークの写真を画面いっぱいに表示する */
export function PhotoViewer({ url, path, onClose }: { url: string | null; path: string | null; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={url !== null} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.background }]}>
        {url && (
          <Image
            source={{ uri: url, cacheKey: path ?? undefined }}
            style={styles.image}
            contentFit="contain"
            accessibilityLabel="写真"
          />
        )}
        <View
          style={[
            styles.close,
            { top: insets.top + Spacing.two, backgroundColor: theme.surface, borderColor: theme.line },
            hardShadow(theme.shadow, 2),
          ]}>
          <IconButton name="close" label="閉じる" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  image: { flex: 1 },
  close: {
    position: 'absolute',
    right: Spacing.three,
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
