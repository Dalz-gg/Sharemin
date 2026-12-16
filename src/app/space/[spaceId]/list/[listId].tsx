import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Chip,
  EmptyState,
  ErrorText,
  Icon,
  IconButton,
  Loading,
  type IconName,
} from '@/components/ui';
import { MaxContentWidth, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { toMessage } from '@/lib/errors';
import {
  addItem,
  fetchItems,
  fetchList,
  formatDate,
  formatPrice,
  isOverdue,
  ListKinds,
  subscribeToSpaceLists,
  updateItem,
  type List,
  type ListItem,
} from '@/lib/lists';
import { useSpace } from '@/lib/space-context';

export default function ListDetailScreen() {
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const userId = useUserId();
  const { spaceId } = useSpace();
  const [list, setList] = useState<List | null>(null);
  const [items, setItems] = useState<ListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(async () => {
    try {
      const [loadedList, loadedItems] = await Promise.all([fetchList(listId), fetchItems(listId)]);
      setList(loadedList);
      setItems(loadedItems);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setLoading(false);
    }
  }, [listId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 友達の追加やチェックを、すぐ画面に反映する
  useEffect(() => subscribeToSpaceLists(spaceId, load), [spaceId, load]);

  async function add() {
    const title = draft.trim();
    if (!title || adding) return;
    setAdding(true);
    setError(null);
    try {
      const created = await addItem(listId, title, userId);
      setItems((current) => [...current.filter((item) => item.id !== created.id), created]);
      setDraft('');
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setAdding(false);
    }
  }

  async function toggle(item: ListItem) {
    // 先に画面を変えてから保存する（すばやく反応させるため）
    setItems((current) => current.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)));
    try {
      await updateItem(item.id, { done: !item.done });
    } catch (e) {
      setError(toMessage(e));
      load();
    }
  }

  if (loading) return <Loading />;

  if (!list) {
    return (
      <EmptyState icon="search-outline" title="リストが見つかりません" message="削除された可能性があります。" />
    );
  }

  const open = items.filter((item) => !item.done);
  const done = items.filter((item) => item.done);
  const info = ListKinds[list.kind];

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
      <Stack.Screen
        options={{
          title: list.title,
          headerRight: () => (
            <IconButton
              name="ellipsis-horizontal"
              label="リストを編集"
              onPress={() =>
                router.push({ pathname: '/space/[spaceId]/list-form', params: { spaceId, listId } })
              }
            />
          ),
        }}
      />

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={styles.meta}>
            <Chip icon={info.icon} label={info.label} />
            {list.visibility === 'private' && <Chip icon="lock-closed-outline" label="自分だけ" />}
            <AppText variant="small" color="textTertiary">
              {done.length} / {items.length} 完了
            </AppText>
          </View>
          <ErrorText message={error} />

          {items.length === 0 ? (
            <EmptyState icon={info.icon} title="まだ何もありません" message="下の欄から追加しましょう。" />
          ) : (
            <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {open.length === 0 && (
                <View style={styles.allDone}>
                  <Icon name="checkmark-done-outline" size={18} color="primary" />
                  <AppText color="textSecondary">すべて完了しました</AppText>
                </View>
              )}
              {open.map((item, index) => (
                <ItemRow key={item.id} item={item} first={index === 0} onToggle={() => toggle(item)} />
              ))}
            </View>
          )}

          {done.length > 0 && (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowDone((v) => !v)}
                style={styles.doneHeader}>
                <Icon name={showDone ? 'chevron-down' : 'chevron-forward'} size={16} color="textSecondary" />
                <AppText variant="label" color="textSecondary">
                  完了済み {done.length}件
                </AppText>
              </Pressable>
              {showDone && (
                <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  {done.map((item, index) => (
                    <ItemRow key={item.id} item={item} first={index === 0} onToggle={() => toggle(item)} />
                  ))}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* すばやく追加する欄 */}
      <View
        style={[
          styles.composer,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.two) + Spacing.one,
          },
        ]}>
        <View style={styles.composerInner}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="追加する…"
            placeholderTextColor={theme.textTertiary}
            onSubmitEditing={add}
            submitBehavior="submit"
            returnKeyType="done"
            maxLength={100}
            style={[
              styles.composerInput,
              Typography.body,
              { color: theme.text, backgroundColor: theme.surfaceMuted },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="追加"
            onPress={add}
            disabled={!draft.trim() || adding}
            style={[
              styles.addButton,
              { backgroundColor: theme.primary, opacity: !draft.trim() || adding ? 0.4 : 1 },
            ]}>
            <Icon name="arrow-up" size={20} color="onPrimary" />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** リストの 1 行 */
function ItemRow({ item, first, onToggle }: { item: ListItem; first: boolean; onToggle: () => void }) {
  const theme = useTheme();
  const { spaceId, memberName } = useSpace();

  const details: { icon: IconName; label: string; warn?: boolean }[] = [];
  if (item.place_name) details.push({ icon: 'location-outline', label: item.place_name });
  if (item.price !== null) details.push({ icon: 'pricetag-outline', label: formatPrice(item.price) });
  if (item.due_date)
    details.push({
      icon: 'calendar-outline',
      label: formatDate(item.due_date),
      warn: !item.done && isOverdue(item.due_date),
    });
  if (item.assignee_id) details.push({ icon: 'person-outline', label: memberName(item.assignee_id) });
  if (item.url) details.push({ icon: 'link-outline', label: 'リンク' });
  if (item.note) details.push({ icon: 'document-text-outline', label: 'メモ' });

  return (
    <View
      style={[
        styles.itemRow,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
      ]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.done }}
        accessibilityLabel={item.title}
        onPress={onToggle}
        hitSlop={10}
        style={[
          styles.check,
          {
            borderColor: item.done ? theme.primary : theme.textTertiary,
            backgroundColor: item.done ? theme.primary : 'transparent',
          },
        ]}>
        {item.done && <Icon name="checkmark" size={15} color="onPrimary" />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        style={styles.itemBody}
        onPress={() =>
          router.push({ pathname: '/space/[spaceId]/item/[itemId]', params: { spaceId, itemId: item.id } })
        }>
        <AppText
          color={item.done ? 'textTertiary' : 'text'}
          style={item.done && styles.doneText}
          numberOfLines={2}>
          {item.title}
        </AppText>
        {details.length > 0 && (
          <View style={styles.details}>
            {details.map((d) => (
              <View key={d.icon} style={styles.detail}>
                <Icon name={d.icon} size={12} color={d.warn ? 'danger' : 'textTertiary'} />
                <AppText variant="small" color={d.warn ? 'danger' : 'textSecondary'} numberOfLines={1}>
                  {d.label}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </Pressable>
      <Icon name="chevron-forward" size={16} color="textTertiary" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  group: { borderWidth: 1, borderRadius: Radius.large, paddingHorizontal: Spacing.three },
  allDone: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  doneHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, paddingVertical: Spacing.one },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three - 2 },
  check: {
    width: 24,
    height: 24,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: { flex: 1, gap: Spacing.one },
  doneText: { textDecorationLine: 'line-through' },
  details: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: 2 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 180 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, paddingHorizontal: Spacing.three },
  composerInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  composerInput: {
    flex: 1,
    outlineStyle: 'solid',
    outlineWidth: 0,
    minHeight: 44,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
