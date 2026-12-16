import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText, Card, EmptyState, Icon } from '@/components/ui';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import {
  createDocument,
  DocumentKinds,
  formatUpdated,
  updateDocument,
  type Document,
} from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';

type Props = {
  docs: Document[];
  /** 一覧を手元で書き換える（保存を待たずにすぐ反映するため） */
  setDocs: (update: (current: Document[]) => Document[]) => void;
  onError: (message: string | null) => void;
  reload: () => void;
};

/** メモ：すぐ書ける短いメモ。ピン留めしたものが上に来る */
export function MemoSection({ docs, setDocs, onError, reload }: Props) {
  return (
    <>
      <QuickMemo setDocs={setDocs} onError={onError} />
      {docs.length === 0 ? (
        <EmptyState icon={DocumentKinds.memo.icon} title="メモはまだありません" message={DocumentKinds.memo.empty} />
      ) : (
        <View style={styles.list}>
          {docs.map((doc) => (
            <MemoCard key={doc.id} memo={doc} setDocs={setDocs} onError={onError} reload={reload} />
          ))}
        </View>
      )}
    </>
  );
}

/** 一番上の「すばやくメモ」欄 */
function QuickMemo({ setDocs, onError }: Pick<Props, 'setDocs' | 'onError'>) {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId } = useSpace();
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [focused, setFocused] = useState(false);

  async function add() {
    const body = draft.trim();
    if (!body || adding) return;
    setAdding(true);
    onError(null);
    try {
      const created = await createDocument(spaceId, 'memo', userId, { body, visibility: 'space' });
      // ピン留めの後ろ（ピンなしの先頭）に入れる
      setDocs((current) => {
        const rest = current.filter((d) => d.id !== created.id);
        const pinned = rest.filter((d) => d.pinned);
        return [...pinned, created, ...rest.filter((d) => !d.pinned)];
      });
      setDraft('');
    } catch (e) {
      onError(toMessage(e));
    } finally {
      setAdding(false);
    }
  }

  const disabled = !draft.trim() || adding;
  return (
    <View
      style={[
        styles.quick,
        { backgroundColor: theme.surface, borderColor: focused ? theme.primary : theme.border },
      ]}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="メモを書く…"
        placeholderTextColor={theme.textTertiary}
        multiline
        maxLength={2000}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.quickInput, Typography.body, { color: theme.text }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="メモを追加"
        onPress={add}
        disabled={disabled}
        style={[styles.addButton, { backgroundColor: theme.primary, opacity: disabled ? 0.4 : 1 }]}>
        <Icon name="arrow-up" size={20} color="onPrimary" />
      </Pressable>
    </View>
  );
}

function MemoCard({ memo, setDocs, onError, reload }: { memo: Document } & Omit<Props, 'docs'>) {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, memberName } = useSpace();
  const mine = memo.created_by === userId;

  async function togglePin() {
    const pinned = !memo.pinned;
    // 先に並びを変えてから保存する
    setDocs((current) => {
      const next = current.map((d) => (d.id === memo.id ? { ...d, pinned } : d));
      return [...next.filter((d) => d.pinned), ...next.filter((d) => !d.pinned)];
    });
    try {
      await updateDocument(memo.id, { pinned });
    } catch (e) {
      onError(toMessage(e));
      reload();
    }
  }

  return (
    // カード全体で開き、右上のピンだけは別のボタンにする（押したときに両方が反応しないよう、並べて置く）
    <Card style={[styles.memoCard, memo.pinned && { borderColor: theme.primary, backgroundColor: theme.primarySoft }]}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: memo.id } })}
        style={({ pressed }) => [styles.memoMain, pressed && { opacity: 0.6 }]}>
        {memo.title.trim() !== '' && (
          <AppText variant="heading" numberOfLines={1}>
            {memo.title}
          </AppText>
        )}
        <AppText numberOfLines={6}>{memo.body}</AppText>
        <View style={styles.meta}>
          {memo.visibility === 'private' && <Icon name="lock-closed-outline" size={12} color="textTertiary" />}
          <AppText variant="small" color="textTertiary" numberOfLines={1}>
            {memberName(memo.created_by)}・{formatUpdated(memo.updated_at)}
          </AppText>
        </View>
      </Pressable>
      {mine ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={memo.pinned ? 'ピン留めを外す' : 'ピン留めする'}
          onPress={togglePin}
          style={({ pressed }) => [styles.pinButton, pressed && { opacity: 0.6 }]}>
          <Icon name={memo.pinned ? 'pin' : 'pin-outline'} size={18} color={memo.pinned ? 'primary' : 'textTertiary'} />
        </Pressable>
      ) : (
        memo.pinned && (
          <View style={styles.pinButton}>
            <Icon name="pin" size={18} color="primary" />
          </View>
        )
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  quick: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.large,
    padding: Spacing.two,
    paddingLeft: Spacing.three,
  },
  quickInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 160,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  addButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  memoCard: { padding: 0, flexDirection: 'row', alignItems: 'flex-start', overflow: 'hidden' },
  memoMain: { flex: 1, gap: Spacing.half, padding: Spacing.three, paddingRight: 0 },
  pinButton: { padding: Spacing.three },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, marginTop: Spacing.one + 2 },
});
