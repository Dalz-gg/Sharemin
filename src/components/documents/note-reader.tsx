/** 思い出アルバムノートを読む（ページは横にめくる）。編集・ダウンロード・いいね・コメントもここ */
import { Stack } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { AppText, Button, Card, ErrorText, Icon, type IconName } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePhotoUrls } from '@/lib/albums';
import type { Document } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { pagePhotoPaths, readNoteContent } from '@/lib/note-design';
import { exportLabel, exportPages, type PageNode } from '@/lib/note-export';

import { NotePageView } from './note-page';
import { NoteSocial } from './note-social';

export function NoteReader({
  doc,
  author,
  note,
  onEdit,
  social = true,
  editors = [],
}: {
  doc: Document;
  author: string;
  note?: string;
  /** 編集できる人だけに渡す */
  onEdit?: () => void;
  /** いいね・コメントを出すか（自分だけのノートでは出さない） */
  social?: boolean;
  /** いま編集している人の名前 */
  editors?: string[];
}) {
  const pages = useMemo(() => readNoteContent(doc.content), [doc.content]);
  const theme = useTheme();
  const urls = usePhotoUrls(pages.flatMap((p) => pagePhotoPaths(p)));
  const [width, setWidth] = useState(0);
  const pageRefs = useRef<(PageNode | null)[]>([]);
  const scroller = useRef<ScrollViewInstance>(null);
  const [current, setCurrent] = useState(0);
  const index = Math.min(current, Math.max(0, pages.length - 1));

  function goTo(next: number) {
    const target = Math.max(0, Math.min(pages.length - 1, next));
    scroller.current?.scrollTo({ x: target * width, animated: true });
    setCurrent(target);
  }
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

      {editors.length > 0 && (
        <View style={styles.meta}>
          <Icon name="create-outline" size={14} color="primary" />
          <AppText variant="small" color="primary">
            {editors.join('、')} さんが編集中
          </AppText>
        </View>
      )}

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
          width > 0 && (
            <>
              {/* ページは横にスワイプしてめくる */}
              <ScrollView
                ref={scroller}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={(e) => {
                  const next = Math.round(e.nativeEvent.contentOffset.x / width);
                  if (next !== current) setCurrent(next);
                }}
                style={styles.pager}>
                {pages.map((page, i) => (
                  <View key={page.id} style={{ width }}>
                    {/* この View ごと画像にする（collapsable={false} がないと Android で写せない） */}
                    <View
                      collapsable={false}
                      ref={(view) => {
                        pageRefs.current[i] = view as PageNode | null;
                      }}>
                      <NotePageView page={page} width={width} urls={urls} showEmpty={false} />
                    </View>
                  </View>
                ))}
              </ScrollView>
              {pages.length > 1 && (
                <View style={styles.pagerBar}>
                  <PagerButton icon="chevron-back" label="前のページ" disabled={index === 0} onPress={() => goTo(index - 1)} />
                  <View style={styles.pagerCenter}>
                    <AppText variant="meta" color="textSecondary">
                      {`${String(index + 1).padStart(2, '0')} / ${String(pages.length).padStart(2, '0')}`}
                    </AppText>
                    {pages.length <= 12 && (
                      <View style={styles.dots}>
                        {pages.map((page, i) => (
                          <Pressable
                            key={page.id}
                            accessibilityRole="button"
                            accessibilityLabel={`${i + 1}ページ目`}
                            hitSlop={6}
                            onPress={() => goTo(i)}>
                            <View
                              style={[
                                styles.dot,
                                i === index ? [styles.dotActive, { backgroundColor: theme.primary }] : { backgroundColor: theme.border },
                              ]}
                            />
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                  <PagerButton
                    icon="chevron-forward"
                    label="次のページ"
                    disabled={index >= pages.length - 1}
                    onPress={() => goTo(index + 1)}
                  />
                </View>
              )}
            </>
          )
        )}
      </View>

      {social && <NoteSocial documentId={doc.id} authorId={doc.created_by} />}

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

function PagerButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.pagerButton,
        { borderColor: theme.border, backgroundColor: theme.surface, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}>
      <Icon name={icon} size={20} color="text" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: Spacing.one },
  headerButton: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingHorizontal: Spacing.two },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  actions: { flexDirection: 'row', gap: Spacing.two },
  pages: { gap: Spacing.three, width: '100%' },
  pager: { width: '100%', ...(Platform.OS === 'web' ? { overscrollBehaviorX: 'contain' } : null) } as object,
  pagerBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  pagerCenter: { flex: 1, alignItems: 'center', gap: Spacing.one + 2 },
  pagerButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.round,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotActive: { width: 18 },
});
