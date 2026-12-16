/**
 * ノートのページを画像にして保存する（スマホ：写真アプリに保存）
 * Web 版は note-export.web.ts（画像ファイルとしてダウンロード）
 */
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { PixelRatio } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** 画像にする View（ref で受け取ったもの） */
export type PageNode = Parameters<typeof captureRef>[0];

/** 保存する画像の幅（ピクセル） */
const EXPORT_WIDTH = 1200;

export const exportLabel = '写真に保存';

export async function exportPages(
  pages: (PageNode | null)[],
  _title: string,
  onProgress: (done: number, total: number) => void,
): Promise<number> {
  const { status } = await requestPermissionsAsync(true, ['photo']);
  if (status !== 'granted') throw new Error('media_permission_denied');
  const width = EXPORT_WIDTH / PixelRatio.get();
  let saved = 0;
  onProgress(0, pages.length);
  for (const view of pages) {
    if (view) {
      const uri = await captureRef(view, {
        format: 'jpg',
        quality: 0.92,
        result: 'tmpfile',
        width,
        height: (width * 4) / 3,
      });
      await Asset.create(uri);
      saved += 1;
    }
    onProgress(saved, pages.length);
  }
  return saved;
}
