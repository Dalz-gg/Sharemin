import type { IconName } from '@/components/ui';

import { supabase } from './supabase';

export type ListKind = 'wish' | 'todo' | 'want';
export type Visibility = 'space' | 'private';

/** リストの種類ごとの名前・アイコン・入力できる項目 */
export const ListKinds: Record<
  ListKind,
  { label: string; icon: IconName; empty: string; placeholder: string }
> = {
  wish: {
    label: 'やりたいこと',
    icon: 'sparkles-outline',
    empty: '行きたい場所や、一緒にやりたいことを書き出しましょう。',
    placeholder: '例：京都で行きたい所',
  },
  todo: {
    label: 'TODO',
    icon: 'checkmark-done-outline',
    empty: '旅行の準備や買い出しなど、みんなでやることを分担しましょう。',
    placeholder: '例：旅行の準備',
  },
  want: {
    label: '欲しいもの',
    icon: 'gift-outline',
    empty: '欲しいものを書いておくと、プレゼント選びにも役立ちます。',
    placeholder: '例：誕生日に欲しいもの',
  },
};

export const ListKindOrder: ListKind[] = ['wish', 'todo', 'want'];

export type List = {
  id: string;
  space_id: string;
  kind: ListKind;
  title: string;
  visibility: Visibility;
  created_by: string;
  created_at: string;
};

export type ListWithCounts = List & { total: number; done: number };

export type ListItem = {
  id: string;
  list_id: string;
  space_id: string;
  title: string;
  note: string;
  url: string;
  place_name: string;
  price: number | null;
  due_date: string | null;
  assignee_id: string | null;
  done: boolean;
  done_at: string | null;
  done_by: string | null;
  created_by: string;
  created_at: string;
};

const LIST_COLUMNS = 'id, space_id, kind, title, visibility, created_by, created_at';

/** スペースの、ある種類のリスト一覧（完了数つき） */
export async function fetchLists(spaceId: string, kind: ListKind): Promise<ListWithCounts[]> {
  const { data, error } = await supabase
    .from('lists')
    .select(`${LIST_COLUMNS}, list_items(done)`)
    .eq('space_id', spaceId)
    .eq('kind', kind)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(({ list_items, ...list }) => {
    const items = (list_items ?? []) as { done: boolean }[];
    return {
      ...(list as List),
      total: items.length,
      done: items.filter((item) => item.done).length,
    };
  });
}

export async function fetchList(listId: string): Promise<List | null> {
  const { data, error } = await supabase.from('lists').select(LIST_COLUMNS).eq('id', listId).maybeSingle();
  if (error) throw error;
  return data as List | null;
}

export async function createList(values: {
  spaceId: string;
  kind: ListKind;
  title: string;
  visibility: Visibility;
  userId: string;
}): Promise<List> {
  const { data, error } = await supabase
    .from('lists')
    .insert({
      space_id: values.spaceId,
      kind: values.kind,
      title: values.title,
      visibility: values.visibility,
      created_by: values.userId,
    })
    .select(LIST_COLUMNS)
    .single();
  if (error) throw error;
  return data as List;
}

export async function updateList(listId: string, values: Partial<Pick<List, 'title' | 'visibility'>>) {
  const { error } = await supabase.from('lists').update(values).eq('id', listId);
  if (error) throw error;
}

export async function deleteList(listId: string) {
  const { error } = await supabase.from('lists').delete().eq('id', listId);
  if (error) throw error;
}

/** リストの行（未完了→完了の順、それぞれ追加した順） */
export async function fetchItems(listId: string): Promise<ListItem[]> {
  const { data, error } = await supabase
    .from('list_items')
    .select('*')
    .eq('list_id', listId)
    .order('done', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ListItem[];
}

export async function fetchItem(itemId: string): Promise<ListItem | null> {
  const { data, error } = await supabase.from('list_items').select('*').eq('id', itemId).maybeSingle();
  if (error) throw error;
  return data as ListItem | null;
}

export async function addItem(listId: string, title: string, userId: string): Promise<ListItem> {
  const { data, error } = await supabase
    .from('list_items')
    .insert({ list_id: listId, title, created_by: userId })
    .select('*')
    .single();
  if (error) throw error;
  return data as ListItem;
}

export type ItemChanges = Partial<
  Pick<ListItem, 'title' | 'note' | 'url' | 'place_name' | 'price' | 'due_date' | 'assignee_id' | 'done'>
>;

export async function updateItem(itemId: string, values: ItemChanges) {
  const { error } = await supabase.from('list_items').update(values).eq('id', itemId);
  if (error) throw error;
}

export async function deleteItem(itemId: string) {
  const { error } = await supabase.from('list_items').delete().eq('id', itemId);
  if (error) throw error;
}

/**
 * スペースのリストに変更があったら onChange を呼ぶ（友達の追加・チェックをすぐ反映する）
 * 戻り値の関数を呼ぶと、見張るのをやめます。
 */
export function subscribeToSpaceLists(spaceId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`lists:${spaceId}:${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'list_items', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'lists', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------
// 表示用の小さな関数
// ---------------------------------------------------------------------
export function formatPrice(price: number | null): string {
  return price === null ? '' : `¥${price.toLocaleString('ja-JP')}`;
}

/** '2026-12-24' → '12/24（木）' */
export function formatDate(date: string | null): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  const weekday = ['日', '月', '火', '水', '木', '金', '土'][new Date(y, m - 1, d).getDay()];
  return `${m}/${d}（${weekday}）`;
}

/** 期限を過ぎているか */
export function isOverdue(date: string | null): boolean {
  if (!date) return false;
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return date < key;
}
