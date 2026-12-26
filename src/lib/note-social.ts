/**
 * ノートのコメント・いいね（0017_note_social.sql）
 */
import { supabase } from './supabase';

export type NoteComment = { id: string; document_id: string; user_id: string; body: string; created_at: string };
export type NoteLike = { document_id: string; user_id: string; created_at: string };

export async function fetchNoteComments(documentId: string): Promise<NoteComment[]> {
  const { data, error } = await supabase
    .from('note_comments')
    .select('id, document_id, user_id, body, created_at')
    .eq('document_id', documentId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as NoteComment[];
}

export async function addNoteComment(documentId: string, body: string): Promise<void> {
  const { error } = await supabase
    .from('note_comments')
    .insert({ document_id: documentId, body: body.trim().slice(0, 500) });
  if (error) throw error;
}

export async function deleteNoteComment(id: string): Promise<void> {
  const { error } = await supabase.from('note_comments').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchNoteLikes(documentId: string): Promise<NoteLike[]> {
  const { data, error } = await supabase
    .from('note_likes')
    .select('document_id, user_id, created_at')
    .eq('document_id', documentId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as NoteLike[];
}

export async function setNoteLike(documentId: string, userId: string, liked: boolean): Promise<void> {
  const { error } = liked
    ? await supabase.from('note_likes').insert({ document_id: documentId })
    : await supabase.from('note_likes').delete().eq('document_id', documentId).eq('user_id', userId);
  if (error) throw error;
}

/** そのノートのコメント・いいねの変化を見張る */
export function subscribeToNoteSocial(documentId: string, onChange: () => void): () => void {
  const filter = `document_id=eq.${documentId}`;
  const channel = supabase
    .channel(`note-social:${documentId}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'note_comments', filter }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'note_likes', filter }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
