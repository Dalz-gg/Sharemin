/**
 * ノートのページを画像にして保存する（Web 版：PNG ファイルとしてダウンロード）
 */
import { captureRef } from 'react-native-view-shot';

/** 画像にする View（ref で受け取ったもの） */
export type PageNode = Parameters<typeof captureRef>[0];

export const exportLabel = 'ダウンロード';

function safeName(title: string): string {
  return title.replace(/[\\/:*?"<>|]/g, '').trim() || 'note';
}

export async function exportPages(
  pages: (PageNode | null)[],
  title: string,
  onProgress: (done: number, total: number) => void,
): Promise<number> {
  let saved = 0;
  onProgress(0, pages.length);
  for (const [i, view] of pages.entries()) {
    if (view) {
      const dataUri = await captureRef(view, { format: 'png', result: 'data-uri' });
      // data: のままだとファイル名が付かないブラウザがあるので、Blob にしてから渡す
      const blob = await (await fetch(dataUri)).blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeName(title)}-${i + 1}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      saved += 1;
      // 続けてダウンロードすると止められるブラウザがあるので、少し待つ
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    onProgress(saved, pages.length);
  }
  return saved;
}
