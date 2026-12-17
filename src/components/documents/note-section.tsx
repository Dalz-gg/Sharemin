import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeInView, PressableScale } from '@/components/motion';
import { AppText, Button, EmptyState, Icon, Tape } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePhotoUrls } from '@/lib/albums';
import { DocumentKinds, firstLine, formatUpdated, type Document } from '@/lib/documents';
import { pagePhotoPaths, readNoteContent, textPage } from '@/lib/note-design';
import { useSpace } from '@/lib/space-context';

import { NotePageView } from './note-page';

/** ノート：思い出アルバムノートの一覧（1 ページ目を表紙にして 2 列に並べる） */
export function NoteSection({ docs }: { docs: Document[] }) {
  const { spaceId } = useSpace();
  const [width, setWidth] = useState(0);
  const openNew = () =>
    router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: 'new', kind: 'note' } });

  const covers = useMemo(() => docs.map((doc) => ({ doc, pages: readNoteContent(doc.content) })), [docs]);
  const urls = usePhotoUrls(covers.flatMap(({ pages }) => (pages[0] ? pagePhotoPaths(pages[0], true) : [])));

  if (docs.length === 0) {
    return (
      <EmptyState
        icon={DocumentKinds.note.icon}
        title="思い出アルバムノートを作ろう"
        message="写真を貼って、背景やシール、マスキングテープで自由にデコレーションできます。旅行のしおりやレシピなど、文字だけのノートも作れます。"
        action={<Button title="ノートを作る" icon="create-outline" onPress={openNew} />}
      />
    );
  }

  const gap = Spacing.three;
  const cardWidth = width > 0 ? Math.floor((width - gap) / 2) : 0;

  return (
    <>
      <Button title="新しいノート" icon="create-outline" variant="secondary" onPress={openNew} />
      <View style={[styles.grid, { gap }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {cardWidth > 0 &&
          covers.map(({ doc, pages }, i) => (
            <FadeInView key={doc.id} index={i}>
              <NoteCover note={doc} cover={pages[0]} pageCount={pages.length} width={cardWidth} urls={urls} />
            </FadeInView>
          ))}
      </View>
    </>
  );
}

function NoteCover({
  note,
  cover,
  pageCount,
  width,
  urls,
}: {
  note: Document;
  cover: ReturnType<typeof readNoteContent>[number] | undefined;
  pageCount: number;
  width: number;
  urls: Record<string, string>;
}) {
  const theme = useTheme();
  const { spaceId, memberName } = useSpace();
  const page = cover ?? textPage(firstLine(note.body) ? note.body : note.title);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={note.title}
      onPress={() => router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: note.id } })}
      style={[styles.card, { width }]}>
      <View>
        <NotePageView page={page} width={width} urls={urls} thumbs showEmpty={false} />
        {/* マスキングテープで留めたように */}
        <Tape width={Math.min(64, width * 0.38)} style={{ left: width * 0.3 }} />
        {/* 本の背のような帯 */}
        <View style={[styles.spine, { backgroundColor: theme.primary }]} />
        {pageCount > 1 && (
          <View style={[styles.pages, { backgroundColor: theme.surface }]}>
            <Icon name="copy-outline" size={11} color="textSecondary" />
            <AppText variant="small" color="textSecondary">
              {pageCount}
            </AppText>
          </View>
        )}
      </View>
      <View style={styles.titleRow}>
        <AppText variant="label" numberOfLines={1} style={styles.flexShrink}>
          {note.title}
        </AppText>
        {note.visibility === 'private' && <Icon name="lock-closed-outline" size={12} color="textTertiary" />}
      </View>
      <AppText variant="small" color="textTertiary" numberOfLines={1}>
        {memberName(note.created_by)}・{formatUpdated(note.updated_at)}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { gap: Spacing.half },
  spine: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
    opacity: 0.75,
  },
  pages: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.pill,
    opacity: 0.92,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, marginTop: Spacing.one },
  flexShrink: { flexShrink: 1 },
});
