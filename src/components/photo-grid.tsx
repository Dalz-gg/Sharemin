import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { AppText } from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePhotoUrls, type Photo } from '@/lib/albums';

/** 写真の上に重ねる暗い下地と、その上の文字・アイコンの色（テーマによらず同じ） */
export const SCRIM = 'rgba(0,0,0,0.42)';
export const ON_SCRIM = '#FFFFFF';

/** 一時的な URL の写真を表示する（URL が変わっても同じ写真はキャッシュを使う） */
export function StoredImage({
  path,
  url,
  style,
  contentFit = 'cover',
  label,
}: {
  path: string;
  url: string | undefined;
  style: StyleProp<ViewStyle>;
  contentFit?: 'cover' | 'contain';
  label?: string;
}) {
  const theme = useTheme();
  return (
    <View style={[style, { backgroundColor: theme.surfaceMuted, overflow: 'hidden' }]}>
      {url ? (
        <Image
          source={{ uri: url, cacheKey: path }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          transition={150}
          accessibilityLabel={label ?? '写真'}
        />
      ) : null}
    </View>
  );
}

/** 写真を 3 列（など）で並べる。幅に合わせて大きさが決まる */
export function PhotoGrid({
  photos,
  columns = 3,
  onPress,
  likeCounts,
  max,
}: {
  photos: Photo[];
  columns?: number;
  onPress: (photo: Photo) => void;
  likeCounts?: Record<string, number>;
  max?: number;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const shown = max ? photos.slice(0, max) : photos;
  const urls = usePhotoUrls(shown.map((p) => p.thumb_path));
  const gap = Spacing.one;
  const size = width ? Math.floor((width - gap * (columns - 1)) / columns) : 0;

  return (
    <View style={[styles.grid, { gap }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {size > 0 &&
        shown.map((photo, i) => (
          // 写真は順番にふわっと出し、押すと少しへこむ
          <FadeInView key={photo.id} index={i}>
            <PressableScale
              accessibilityRole="imagebutton"
              accessibilityLabel={photo.caption || '写真を開く'}
              onPress={() => onPress(photo)}
              scaleTo={0.95}>
              <StoredImage
                path={photo.thumb_path}
                url={urls[photo.thumb_path]}
                style={[styles.tile, { width: size, height: size, borderColor: theme.border }]}
                label={photo.caption}
              />
              {!!likeCounts?.[photo.id] && <LikeBadge count={likeCounts[photo.id]} />}
            </PressableScale>
          </FadeInView>
        ))}
    </View>
  );
}

function LikeBadge({ count }: { count: number }) {
  return (
    <PopIn style={styles.badge}>
      <Ionicons name="heart" size={11} color={ON_SCRIM} />
      <AppText variant="meta" style={{ color: ON_SCRIM }}>
        {count}
      </AppText>
    </PopIn>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // 写真は small の角丸と細い枠
  tile: { borderRadius: Radius.small, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  badge: {
    position: 'absolute',
    right: Spacing.one,
    bottom: Spacing.one,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
    paddingHorizontal: Spacing.one + 2,
    borderRadius: Radius.pill,
    backgroundColor: SCRIM,
  },
});
