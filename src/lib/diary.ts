/**
 * 日記のコメント・ブックマーク・写真（0011_diary_social.sql）
 */
import type { IconName } from '@/components/ui';

import type { Document } from './documents';
import type { PhotoRef } from './note-design';
import { supabase } from './supabase';

export const MAX_DIARY_PHOTOS = 4;

export type DiaryComment = { id: string; document_id: string; user_id: string; body: string; created_at: string };

export async function fetchDiaryComments(documentId: string): Promise<DiaryComment[]> {
  const { data, error } = await supabase
    .from('diary_comments')
    .select('id, document_id, user_id, body, created_at')
    .eq('document_id', documentId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as DiaryComment[];
}

export async function addDiaryComment(documentId: string, body: string): Promise<void> {
  // space_id はデータベースが日記と同じものに直す（ここは入力欄を埋めるためだけ）
  const { error } = await supabase
    .from('diary_comments')
    .insert({ document_id: documentId, body: body.trim(), space_id: '00000000-0000-0000-0000-000000000000' });
  if (error) throw error;
}

export async function deleteDiaryComment(id: string): Promise<void> {
  const { error } = await supabase.from('diary_comments').delete().eq('id', id);
  if (error) throw error;
}

export function subscribeToDiaryComments(documentId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`diary_comments:${documentId}:${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'diary_comments', filter: `document_id=eq.${documentId}` },
      onChange,
    )
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'diary_comments' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/** 自分がブックマークした日記の id */
export async function fetchDiaryBookmarks(): Promise<Set<string>> {
  const { data, error } = await supabase.from('diary_bookmarks').select('document_id');
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.document_id as string));
}

export async function setDiaryBookmark(documentId: string, userId: string, on: boolean): Promise<void> {
  if (on) {
    const { error } = await supabase.from('diary_bookmarks').insert({ document_id: documentId });
    if (error && error.code !== '23505') throw error;
  } else {
    const { error } = await supabase.from('diary_bookmarks').delete().eq('document_id', documentId).eq('user_id', userId);
    if (error) throw error;
  }
}

/** 日記に付けた写真（documents.content.photos） */
export function diaryPhotos(doc: Pick<Document, 'content'> | null): PhotoRef[] {
  const list = (doc?.content as { photos?: unknown } | undefined)?.photos;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p): p is PhotoRef => Boolean(p) && typeof (p as PhotoRef).path === 'string')
    .slice(0, MAX_DIARY_PHOTOS);
}

// ---------------------------------------------------------------------
// リアクション（気分とコメントに、1 人 1 つ。0013_diary_reactions.sql）
// トークのリアクションと同じアイコンにそろえています
// ---------------------------------------------------------------------
export type DiaryReactionKind = 'heart' | 'thumbs-up' | 'happy' | 'sad' | 'star' | 'check';

export const DiaryReactions: { kind: DiaryReactionKind; icon: IconName; label: string; color: string }[] = [
  { kind: 'heart', icon: 'heart', label: 'すき', color: '#E0607E' },
  { kind: 'thumbs-up', icon: 'thumbs-up', label: 'いいね', color: '#4F86D6' },
  { kind: 'happy', icon: 'happy', label: 'うれしい', color: '#E8A33D' },
  { kind: 'sad', icon: 'sad', label: 'かなしい', color: '#6B7A8C' },
  { kind: 'star', icon: 'star', label: 'すごい', color: '#D9B23A' },
  { kind: 'check', icon: 'checkmark-circle', label: 'りょうかい', color: '#5E9E78' },
];

export function diaryReactionInfo(kind: DiaryReactionKind) {
  return DiaryReactions.find((r) => r.kind === kind) ?? DiaryReactions[0];
}

export type DiaryReaction = {
  id: string;
  document_id: string;
  comment_id: string | null;
  user_id: string;
  reaction: DiaryReactionKind;
};

const REACTION_COLUMNS = 'id, document_id, comment_id, user_id, reaction';

/** 日記（いくつか）へのリアクション。withComments が false なら気分へのものだけ */
export async function fetchDiaryReactions(documentIds: string[], withComments = true): Promise<DiaryReaction[]> {
  const result: DiaryReaction[] = [];
  for (let i = 0; i < documentIds.length; i += 100) {
    let query = supabase.from('diary_reactions').select(REACTION_COLUMNS).in('document_id', documentIds.slice(i, i + 100));
    if (!withComments) query = query.is('comment_id', null);
    const { data, error } = await query.order('created_at');
    if (error) throw error;
    result.push(...((data ?? []) as DiaryReaction[]));
  }
  return result;
}

/** リアクションを付ける・付け替える・外す（reaction が null なら外す） */
export async function setDiaryReaction(
  target: { documentId: string; commentId: string | null },
  userId: string,
  reaction: DiaryReactionKind | null,
): Promise<void> {
  let remove = supabase.from('diary_reactions').delete().eq('user_id', userId);
  remove = target.commentId ? remove.eq('comment_id', target.commentId) : remove.eq('document_id', target.documentId).is('comment_id', null);
  const { error } = await remove;
  if (error) throw error;
  if (!reaction) return;
  const { error: insertError } = await supabase
    .from('diary_reactions')
    .insert({ document_id: target.documentId, comment_id: target.commentId, reaction });
  if (insertError) throw insertError;
}

export function subscribeToDiaryReactions(onChange: () => void): () => void {
  const channel = supabase
    .channel(`diary_reactions:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'diary_reactions' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
