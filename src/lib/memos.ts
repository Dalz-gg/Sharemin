/**
 * 共有メモ（documents の memo）
 *   ・本文の書式は content.html、一覧や検索用の文字だけの本文は body に入れる
 *   ・最後に編集した人と時刻は content.last_by / last_at
 *   ・開いている人（いまの参加者）は Realtime の presence で知らせ合う
 */
import type { RealtimeChannel } from '@supabase/supabase-js';

import { createDocument, updateDocument, type Document } from './documents';
import { supabase } from './supabase';

const BODY_MAX = 20000;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** メモの HTML（前からある文字だけのメモは、1 行目をタイトルにして HTML にする） */
export function memoHtml(doc: Pick<Document, 'content' | 'body' | 'title'> | null): string {
  const html = (doc?.content as { html?: unknown } | undefined)?.html;
  if (typeof html === 'string' && html.trim()) return html;
  if (!doc) return '';
  const lines = [doc.title.trim(), ...doc.body.split('\n')].filter((line, i) => i > 0 || line);
  if (!lines.length) return '';
  const [first, ...rest] = lines;
  return `<h1>${escapeHtml(first)}</h1>${rest.map((l) => `<div>${l ? escapeHtml(l) : '<br>'}</div>`).join('')}`;
}

export function memoLastEditor(doc: Pick<Document, 'content' | 'created_by'>): { by: string; at: string | null } {
  const c = (doc.content ?? {}) as { last_by?: unknown; last_at?: unknown };
  return {
    by: typeof c.last_by === 'string' ? c.last_by : doc.created_by,
    at: typeof c.last_at === 'string' ? c.last_at : null,
  };
}

/** 文字だけの本文から、タイトル（1 行目）と残りに分ける */
export function splitMemoText(text: string): { title: string; rest: string } {
  const lines = text.split('\n').map((l) => l.trim());
  const index = lines.findIndex((l) => l !== '');
  if (index < 0) return { title: '', rest: '' };
  return {
    title: lines[index],
    rest: lines
      .slice(index + 1)
      .filter(Boolean)
      .join(' '),
  };
}

export function memoValues(html: string, text: string, userId: string) {
  const { title } = splitMemoText(text);
  return {
    title: title.slice(0, 60),
    body: text.slice(0, BODY_MAX),
    content: { html, last_by: userId, last_at: new Date().toISOString() } as Record<string, unknown>,
  };
}

export async function saveMemo(
  spaceId: string,
  userId: string,
  docId: string | null,
  html: string,
  text: string,
  extra: Partial<{ pinned: boolean; visibility: 'space' | 'private' }> = {},
): Promise<Document | null> {
  const values = { ...memoValues(html, text, userId), ...extra };
  if (docId) {
    await updateDocument(docId, values);
    return null;
  }
  return createDocument(spaceId, 'memo', userId, { visibility: 'space', ...values });
}

/** 1 つのメモの変化を見張る */
export function subscribeToMemo(docId: string, onUpdate: (doc: Document) => void, onDelete: () => void): () => void {
  const channel = supabase
    .channel(`memo:${docId}:${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'documents', filter: `id=eq.${docId}` },
      (payload) => onUpdate(payload.new as Document),
    )
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'documents' }, (payload) => {
      if ((payload.old as { id?: string })?.id === docId) onDelete();
    })
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export type MemoPresence = { user_id: string; editing: boolean };

/** いまメモを開いている人を知らせ合う */
export function joinMemoPresence(
  docId: string,
  userId: string,
  onChange: (people: MemoPresence[]) => void,
): { setEditing: (editing: boolean) => void; leave: () => void } {
  const channel: RealtimeChannel = supabase.channel(`memo-presence:${docId}`, {
    config: { presence: { key: userId } },
  });
  let editing = false;
  channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<MemoPresence>();
      const people = Object.values(state)
        .map((list) => list[list.length - 1])
        .filter((p): p is MemoPresence & { presence_ref: string } => Boolean(p?.user_id));
      onChange(people.map((p) => ({ user_id: p.user_id, editing: p.editing })));
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') channel.track({ user_id: userId, editing }).catch(() => undefined);
    });
  return {
    setEditing: (next) => {
      if (next === editing) return;
      editing = next;
      channel.track({ user_id: userId, editing }).catch(() => undefined);
    },
    leave: () => {
      supabase.removeChannel(channel);
    },
  };
}
