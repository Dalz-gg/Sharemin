/** 思い出アルバムノートを読む（ページを上から順に並べる） */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePhotoUrls } from '@/lib/albums';
import type { Document } from '@/lib/documents';
import { pagePhotoPaths, readNoteContent } from '@/lib/note-design';

import { NotePageView } from './note-page';

export function NoteReader({ doc, author, note }: { doc: Document; author: string; note?: string }) {
  const pages = useMemo(() => readNoteContent(doc.content), [doc.content]);
  const urls = usePhotoUrls(pages.flatMap((p) => pagePhotoPaths(p)));
  const [width, setWidth] = useState(0);

  return (
    <>
      <View style={styles.header}>
        <AppText variant="title">{doc.title}</AppText>
        <View style={styles.meta}>
          <Icon name="person-outline" size={14} color="textTertiary" />
          <AppText variant="small" color="textSecondary">
            {author}・{pages.length ? `${pages.length} ページ` : '文字のノート'}
          </AppText>
          {doc.visibility === 'private' && <Icon name="lock-closed-outline" size={12} color="textTertiary" />}
        </View>
      </View>

      <View style={styles.pages} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
        {pages.length === 0 ? (
          <Card>
            <AppText selectable>{doc.body || '（本文なし）'}</AppText>
          </Card>
        ) : (
          width > 0 &&
          pages.map((page, i) => (
            <View key={page.id} style={styles.pageBlock}>
              <NotePageView page={page} width={width} urls={urls} showEmpty={false} />
              <AppText variant="small" color="textTertiary" style={styles.pageNumber}>
                {i + 1} / {pages.length}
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
  header: { gap: Spacing.one },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  pages: { gap: Spacing.four, width: '100%' },
  pageBlock: { gap: Spacing.one },
  pageNumber: { textAlign: 'center' },
});
