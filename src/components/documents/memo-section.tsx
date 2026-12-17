/**
 * メモ：スペースのみんなで書ける「共有メモ」の一覧（iPhone のメモのように）
 *   ・ピンで固定したメモが上。そのあとは新しく書かれた順
 *   ・右下のボタンで新しいメモ。上の検索欄で本文からさがす
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import { MemberAvatar } from '@/components/member-avatar';
import { AppText, EmptyState, Icon } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { DocumentKinds, formatUpdated, type Document } from '@/lib/documents';
import { memoLastEditor, splitMemoText } from '@/lib/memos';
import { useSpace } from '@/lib/space-context';

export function MemoSection({ docs }: { docs: Document[] }) {
  const theme = useTheme();
  const { spaceId } = useSpace();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const list = q ? docs.filter((d) => `${d.title}\n${d.body}`.toLowerCase().includes(q)) : docs;
  const pinned = list.filter((d) => d.pinned);
  const others = list.filter((d) => !d.pinned).sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  const open = (id: string) =>
    router.push({ pathname: '/space/[spaceId]/memo/[memoId]', params: { spaceId, memoId: id } });

  return (
    <View style={styles.root}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.search, { backgroundColor: theme.surfaceMuted }]}>
          <Icon name="search" size={18} color="textTertiary" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="メモをさがす"
            placeholderTextColor={theme.textTertiary}
            style={[styles.searchInput, Typography.body, { color: theme.text }]}
          />
        </View>

        {docs.length === 0 ? (
          <EmptyState
            icon={DocumentKinds.memo.icon}
            title="共有メモはまだありません"
            message="買う物ややりたいことなど、みんなで同じメモを書けます。書いた内容はすぐにメンバーの画面にも届きます。"
          />
        ) : list.length === 0 ? (
          <AppText color="textTertiary" style={styles.center}>
            見つかりませんでした。
          </AppText>
        ) : (
          <>
            {pinned.length > 0 && (
              <FadeInView index={0}>
                <MemoGroup title="ピンで固定" icon="pin" docs={pinned} onOpen={open} />
              </FadeInView>
            )}
            {others.length > 0 && (
              <FadeInView index={1}>
                <MemoGroup title={pinned.length ? 'メモ' : ''} docs={others} onOpen={open} />
              </FadeInView>
            )}
            <AppText variant="small" color="textTertiary" style={styles.center}>
              {`${docs.length} 件のメモ`}
            </AppText>
          </>
        )}
      </ScrollView>

      <PopIn style={styles.fabWrap}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="新しいメモ"
          onPress={() => open('new')}
          scaleTo={0.92}
          style={[styles.fab, { backgroundColor: theme.primary }]}>
          <Icon name="create-outline" size={28} color="onPrimary" />
        </PressableScale>
      </PopIn>
    </View>
  );
}

function MemoGroup({
  title,
  icon,
  docs,
  onOpen,
}: {
  title: string;
  icon?: 'pin';
  docs: Document[];
  onOpen: (id: string) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.group}>
      {title !== '' && (
        <View style={styles.groupTitle}>
          {icon && <Icon name={icon} size={14} color="textSecondary" />}
          <AppText variant="heading" color="textSecondary">
            {title}
          </AppText>
        </View>
      )}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {docs.map((doc, i) => (
          <MemoRow key={doc.id} doc={doc} last={i === docs.length - 1} onPress={() => onOpen(doc.id)} />
        ))}
      </View>
    </View>
  );
}

function MemoRow({ doc, last, onPress }: { doc: Document; last: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { memberName } = useSpace();
  const { title, rest } = splitMemoText(doc.body);
  const editor = memoLastEditor(doc);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.surfaceMuted }]}>
      <View
        style={[styles.rowInner, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
        <View style={styles.flex}>
          <AppText variant="heading" numberOfLines={1}>
            {doc.title.trim() || title || '新規メモ'}
          </AppText>
          <View style={styles.meta}>
            <AppText variant="small" color="textSecondary">
              {formatUpdated(doc.updated_at)}
            </AppText>
            <AppText variant="small" color="textTertiary" numberOfLines={1} style={styles.flex}>
              {rest || '追加のテキストなし'}
            </AppText>
          </View>
          <View style={styles.meta}>
            {doc.visibility === 'private' ? (
              <>
                <Icon name="lock-closed-outline" size={12} color="textTertiary" />
                <AppText variant="small" color="textTertiary">
                  自分だけ
                </AppText>
              </>
            ) : (
              <>
                <Icon name="people-outline" size={13} color="textTertiary" />
                <AppText variant="small" color="textTertiary" numberOfLines={1}>
                  {`共有・最後の編集：${memberName(editor.by)}`}
                </AppText>
              </>
            )}
          </View>
        </View>
        <MemberAvatar userId={editor.by} name={memberName(editor.by)} size={28} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { gap: Spacing.three, paddingBottom: 110 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
  },
  searchInput: { flex: 1, paddingVertical: Spacing.two + 2, outlineStyle: 'solid', outlineWidth: 0 },
  group: { gap: Spacing.two },
  groupTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingHorizontal: Spacing.one },
  card: { borderWidth: 1, borderRadius: Radius.large, overflow: 'hidden' },
  row: { paddingLeft: Spacing.three },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two + 4,
    paddingRight: Spacing.three,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: 2 },
  fabWrap: { position: 'absolute', right: 0, bottom: Spacing.three },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 14px rgba(0,0,0,0.2)',
  },
});
