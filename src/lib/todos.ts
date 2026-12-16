/**
 * TODO（メンバーそれぞれの TODO。お互いに見られて、コメント・リアクションができる）
 */
import type { IconName } from '@/components/ui';
import type { Palette } from '@/constants/theme';

import { supabase } from './supabase';

/** 1 = 高、2 = 中、3 = 低 */
export type Priority = 1 | 2 | 3;

export const Priorities: Record<Priority, { label: string; color: keyof Palette; icon: IconName }> = {
  1: { label: '高', color: 'danger', icon: 'flag' },
  2: { label: '中', color: 'primary', icon: 'flag-outline' },
  3: { label: '低', color: 'textTertiary', icon: 'remove-outline' },
};

export type Todo = {
  id: string;
  space_id: string;
  owner_id: string;
  title: string;
  note: string;
  priority: Priority;
  position: number;
  due_date: string | null;
  due_time: string | null;
  remind_before: number | null;
  is_private: boolean;
  done: boolean;
  done_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ReactionKind = 'like' | 'love' | 'cheer' | 'great' | 'thanks';

export const Reactions: { kind: ReactionKind; label: string; icon: IconName }[] = [
  { kind: 'like', label: 'いいね', icon: 'thumbs-up-outline' },
  { kind: 'love', label: 'すてき', icon: 'heart-outline' },
  { kind: 'cheer', label: 'がんばれ', icon: 'flame-outline' },
  { kind: 'great', label: 'えらい', icon: 'ribbon-outline' },
  { kind: 'thanks', label: 'おつかれ', icon: 'cafe-outline' },
];

export type TodoReaction = { todo_id: string; user_id: string; kind: ReactionKind; created_at: string };

export type TodoComment = { id: string; todo_id: string; user_id: string; body: string; created_at: string };

// ---------------------------------------------------------------------
// TODO
// ---------------------------------------------------------------------
/** スペースの TODO（自分から見えるものすべて） */
export async function fetchTodos(spaceId: string): Promise<Todo[]> {
  const { data, error } = await supabase
    .from('todos')
    .select('*')
    .eq('space_id', spaceId)
    .order('position', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Todo[];
}

export async function fetchTodo(todoId: string): Promise<Todo | null> {
  const { data, error } = await supabase.from('todos').select('*').eq('id', todoId).maybeSingle();
  if (error) throw error;
  return data as Todo | null;
}

export async function addTodo(spaceId: string, title: string, priority: Priority): Promise<Todo> {
  const { data, error } = await supabase
    .from('todos')
    .insert({ space_id: spaceId, title: title.trim(), priority })
    .select('*')
    .single();
  if (error) throw error;
  return data as Todo;
}

export type TodoChanges = Partial<
  Pick<Todo, 'title' | 'note' | 'priority' | 'due_date' | 'due_time' | 'remind_before' | 'is_private' | 'done'>
>;

export async function updateTodo(todoId: string, changes: TodoChanges) {
  const { data, error } = await supabase.from('todos').update(changes).eq('id', todoId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('todo_not_editable');
}

export async function deleteTodo(todoId: string) {
  const { data, error } = await supabase.from('todos').delete().eq('id', todoId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('todo_not_editable');
}

/** 自分の TODO を、渡した順番に並べ替える */
export async function reorderTodos(ids: string[]) {
  const { error } = await supabase.rpc('reorder_todos', { p_ids: ids });
  if (error) throw error;
}

// ---------------------------------------------------------------------
// コメント・リアクション
// ---------------------------------------------------------------------
/** スペースのリアクションとコメントの数（一覧の表示用） */
export async function fetchTodoActivity(
  spaceId: string,
): Promise<{ reactions: TodoReaction[]; commentCounts: Record<string, number> }> {
  const [reactions, comments] = await Promise.all([
    supabase.from('todo_reactions').select('todo_id, user_id, kind, created_at').eq('space_id', spaceId),
    supabase.from('todo_comments').select('todo_id').eq('space_id', spaceId),
  ]);
  if (reactions.error) throw reactions.error;
  if (comments.error) throw comments.error;
  const commentCounts: Record<string, number> = {};
  for (const c of comments.data ?? []) commentCounts[c.todo_id] = (commentCounts[c.todo_id] ?? 0) + 1;
  return { reactions: (reactions.data ?? []) as TodoReaction[], commentCounts };
}

export async function fetchReactions(todoId: string): Promise<TodoReaction[]> {
  const { data, error } = await supabase
    .from('todo_reactions')
    .select('todo_id, user_id, kind, created_at')
    .eq('todo_id', todoId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as TodoReaction[];
}

export async function setReaction(todoId: string, userId: string, kind: ReactionKind, on: boolean) {
  if (on) {
    const { error } = await supabase.from('todo_reactions').insert({ todo_id: todoId, kind });
    // 二重押しは成功とみなす
    if (error && error.code !== '23505') throw error;
  } else {
    const { error } = await supabase
      .from('todo_reactions')
      .delete()
      .eq('todo_id', todoId)
      .eq('user_id', userId)
      .eq('kind', kind);
    if (error) throw error;
  }
}

export async function fetchComments(todoId: string): Promise<TodoComment[]> {
  const { data, error } = await supabase
    .from('todo_comments')
    .select('id, todo_id, user_id, body, created_at')
    .eq('todo_id', todoId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as TodoComment[];
}

export async function addComment(todoId: string, body: string) {
  const { error } = await supabase.from('todo_comments').insert({ todo_id: todoId, body: body.trim() });
  if (error) throw error;
}

export async function deleteComment(commentId: string) {
  const { data, error } = await supabase.from('todo_comments').delete().eq('id', commentId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('comment_not_deletable');
}

/** スペースの TODO・コメント・リアクションに変更があったら onChange を呼ぶ */
export function subscribeToTodos(spaceId: string, onChange: () => void): () => void {
  const filter = `space_id=eq.${spaceId}`;
  const channel = supabase.channel(`todos:${spaceId}:${Math.random().toString(36).slice(2)}`);
  for (const table of ['todos', 'todo_comments', 'todo_reactions']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, onChange);
  }
  channel.subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------
// 並べ方
// ---------------------------------------------------------------------
export type TodoSort = 'manual' | 'priority' | 'due';

export const TodoSorts: { value: TodoSort; label: string; icon: IconName }[] = [
  { value: 'manual', label: '自分で並べた順', icon: 'reorder-three-outline' },
  { value: 'priority', label: '優先度の高い順', icon: 'flag-outline' },
  { value: 'due', label: '期限の近い順', icon: 'calendar-outline' },
];

export function sortTodos(todos: Todo[], sort: TodoSort): Todo[] {
  const list = [...todos];
  const due = (t: Todo) => (t.due_date ? `${t.due_date} ${t.due_time ?? '99'}` : '9999');
  if (sort === 'priority') {
    list.sort((a, b) => a.priority - b.priority || due(a).localeCompare(due(b)) || a.position - b.position);
  } else if (sort === 'due') {
    list.sort((a, b) => due(a).localeCompare(due(b)) || a.priority - b.priority || a.position - b.position);
  } else {
    list.sort((a, b) => a.position - b.position);
  }
  return list;
}
