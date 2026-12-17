/**
 * 日記のコメント・ブックマーク・写真（0011_diary_social.sql）
 */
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
