/** 思い出アルバムノートを読む（ページを上から順に並べる）。編集・ダウンロードのボタンもここ */
import { Stack } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ErrorText, Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePhotoUrls } from '@/lib/albums';
import type { Document } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { pagePhotoPaths, readNoteContent } from '@/lib/note-design';
import { exportLabel, exportPages, type PageNode } from '@/lib/note-export';

import { NotePageView } from './note-page';

export function NoteReader({
  doc,
  author,
  note,
  onEdit,
}: {
  doc: Document;
  author: string;
  note?: string;
  /** 編集できる人だけに渡す */
  onEdit?: () => void;
}) {
  const pages = useMemo(() => readNoteContent(doc.content), [doc.content]);
  const urls = usePhotoUrls(pages.flatMap((p) => pagePhotoPaths(p)));
  const [width, setWidth] = useState(0);
  const pageRefs = useRef<(PageNode | null)[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setError(null);
    setMessage(null);
    try {
      const saved = await exportPages(pageRefs.current.slice(0, pages.length), doc.title, (done, total) =>
        setProgress({ done, total }),
      );
      setMessage(`${saved} ページを画像として保存しました。`);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: 'ノート',
          headerRight: onEdit
            ? () => (
                <Pressable accessibilityRole="button" onPress={onEdit} hitSlop={8} style={styles.headerButton}>
                  <Icon name="create-outline" size={18} color="primary" />
                  <AppText variant="label" color="primary">
                    編集
                  </AppText>
                </Pressable>
              )
            : undefined,
        }}
      />

      <View style={styles.header}>
        <AppText variant="display">{doc.title}</AppText>
        <View style={styles.meta}>
          <Icon name="person-outline" size={14} color="textTertiary" />
          <AppText variant="small" color="textSecondary">
            {author}・{pages.length ? `${pages.length} ページ` : '文字のノート'}
          </AppText>
          {doc.visibility === 'private' && <Icon name="lock-closed-outline" size={12} color="textTertiary" />}
        </View>
      </View>

      <View style={styles.actions}>
        {onEdit && (
          <View style={styles.flex}>
            <Button title="編集する" icon="create-outline" onPress={onEdit} compact />
          </View>
        )}
        {pages.length > 0 && (
          <View style={styles.flex}>
            <Button
              title={progress ? `保存中 ${progress.done}/${progress.total}` : exportLabel}
              icon="download-outline"
              variant="secondary"
              onPress={download}
              loading={progress !== null}
              compact
            />
          </View>
        )}
      </View>
      {message && (
        <View style={styles.meta}>
          <Icon name="checkmark-circle-outline" size={16} color="primary" />
          <AppText variant="small" color="primary">
            {message}
          </AppText>
        </View>
      )}
      <ErrorText message={error} />

      <View style={styles.pages} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
        {pages.length === 0 ? (
          <Card>
            <AppText selectable>{doc.body || '（本文なし）'}</AppText>
          </Card>
        ) : (
          width > 0 &&
          pages.map((page, i) => (
            <View key={page.id} style={styles.pageBlock}>
              {/* この View ごと画像にする（collapsable={false} がないと Android で写せない） */}
              <View
                collapsable={false}
                ref={(view) => {
                  pageRefs.current[i] = view as PageNode | null;
                }}>
                <NotePageView page={page} width={width} urls={urls} showEmpty={false} />
              </View>
              <AppText variant="meta" color="textTertiary" style={styles.pageNumber}>
                {`${String(i + 1).padStart(2, '0')} / ${String(pages.length).padStart(2, '0')}`}
              </AppText>
            </View>
          ))
        )}
      </View>

      {note && (
        <View style={styles.meta}>
          <Icon name="eye-outline" size={14} color="textTertiary" />
          <AppText variant="small" color="textTertiary">
            {note}
          </AppText>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: Spacing.one },
  headerButton: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingHorizontal: Spacing.two },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  actions: { flexDirection: 'row', gap: Spacing.two },
  pages: { gap: Spacing.four, width: '100%' },
  pageBlock: { gap: Spacing.one },
  pageNumber: { textAlign: 'center' },
});
