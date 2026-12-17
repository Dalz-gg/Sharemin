import type { IconName } from '@/components/ui';

import { formatDate, type Visibility } from './lists';
import { supabase } from './supabase';

export type DocumentKind = 'memo' | 'note' | 'diary';

/** 種類ごとの名前・アイコン・空っぽのときの説明 */
export const DocumentKinds: Record<DocumentKind, { label: string; icon: IconName; empty: string }> = {
  memo: {
    label: 'メモ',
    icon: 'document-text-outline',
    empty: '買う物や、ちょっとした連絡など、すぐ書いて共有できます。',
  },
  note: {
    label: 'ノート',
    icon: 'book-outline',
    empty: '旅行のしおりやレシピなど、長めの文章をまとめておけます。',
  },
  diary: {
    label: '日記',
    icon: 'journal-outline',
    empty: 'その日の出来事と気分を残しましょう。最初は「自分だけ」に保存されます。',
  },
};

export const DocumentKindOrder: DocumentKind[] = ['memo', 'note', 'diary'];

// ---------------------------------------------------------------------
// 気分（日記のスタンプ）
// データベースには左の短い名前を保存します（0004_documents.sql の mood の check と同じ）
// 色は、どのテーマと並んでも浮かないよう、落ち着いたトーンにしています
// ---------------------------------------------------------------------
export type MoodKey = 'great' | 'good' | 'okay' | 'tired' | 'sad';

export const Moods: Record<MoodKey, { label: string; color: string }> = {
  great: { label: 'とてもいい', color: '#E8A33D' },
  good: { label: 'いい', color: '#8FA35A' },
  okay: { label: 'ふつう', color: '#B3A992' },
  tired: { label: 'しんどい', color: '#E07A5F' },
  sad: { label: 'つらい', color: '#6B7A8C' },
};

export const MoodOrder: MoodKey[] = ['great', 'good', 'okay', 'tired', 'sad'];

export function isMoodKey(value: string | null | undefined): value is MoodKey {
  return value !== null && value !== undefined && value in Moods;
}

// ---------------------------------------------------------------------
// データ
// ---------------------------------------------------------------------
export type Document = {
  id: string;
  space_id: string;
  kind: DocumentKind;
  title: string;
  body: string;
  mood: MoodKey | null;
  diary_date: string | null;
  pinned: boolean;
  visibility: Visibility;
  /** ノートのページ・付箋の位置など（0008_notes_board.sql） */
  content: Record<string, unknown>;
  /** 日記の気分をメンバーに見せるか */
  share_mood: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

const COLUMNS =
  'id, space_id, kind, title, body, mood, diary_date, pinned, visibility, content, share_mood, created_by, created_at, updated_at';

/** スペースの、ある種類の文書一覧（並び順は種類ごとに変える） */
export async function fetchDocuments(spaceId: string, kind: DocumentKind): Promise<Document[]> {
  let query = supabase.from('documents').select(COLUMNS).eq('space_id', spaceId).eq('kind', kind);
  if (kind === 'memo') {
    // ピン留めを上に、そのあと新しい順
    query = query.order('pinned', { ascending: false }).order('updated_at', { ascending: false });
  } else if (kind === 'note') {
    query = query.order('updated_at', { ascending: false });
  } else {
    query = query.order('diary_date', { ascending: false }).order('created_at', { ascending: false });
  }
  const { data, error } = await query.limit(300);
  if (error) throw error;
  return (data ?? []) as Document[];
}

export async function fetchDocument(docId: string): Promise<Document | null> {
  const { data, error } = await supabase.from('documents').select(COLUMNS).eq('id', docId).maybeSingle();
  if (error) throw error;
  return data as Document | null;
}

/** 自分がその日に書いた日記（なければ null） */
export async function findMyDiary(spaceId: string, userId: string, date: string): Promise<Document | null> {
  const { data, error } = await supabase
    .from('documents')
    .select(COLUMNS)
    .eq('space_id', spaceId)
    .eq('kind', 'diary')
    .eq('created_by', userId)
    .eq('diary_date', date)
    .maybeSingle();
  if (error) throw error;
  return data as Document | null;
}

export type DocumentValues = {
  title: string;
  body: string;
  mood: MoodKey | null;
  diary_date: string | null;
  pinned: boolean;
  visibility: Visibility;
  content: Record<string, unknown>;
  share_mood: boolean;
};

export async function createDocument(
  spaceId: string,
  kind: DocumentKind,
  userId: string,
  values: Partial<DocumentValues>,
): Promise<Document> {
  const { data, error } = await supabase
    .from('documents')
    .insert({ space_id: spaceId, kind, created_by: userId, ...values })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return data as Document;
}

export async function updateDocument(docId: string, values: Partial<DocumentValues>) {
  const { data, error } = await supabase.from('documents').update(values).eq('id', docId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('document_not_editable');
}

export async function deleteDocument(docId: string) {
  const { error } = await supabase.from('documents').delete().eq('id', docId);
  if (error) throw error;
}

/** 「その日の日記はもうある」というエラーか */
export function isDuplicateDiary(error: unknown): boolean {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  return message.includes('documents_one_diary_per_day');
}

/**
 * スペースのメモ・ノート・日記に変更があったら onChange を呼ぶ
 * 戻り値の関数を呼ぶと、見張るのをやめます。
 */
export function subscribeToSpaceDocuments(spaceId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`documents:${spaceId}:${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'documents', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'documents', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    // 削除の知らせは絞り込みができないので、すべて受け取って読み直す
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'documents' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------
// みんなの気分（日記の気分だけ。本文が「自分だけ」でも、気分を見せる設定なら届く）
// ---------------------------------------------------------------------
export type SpaceMood = { id?: string; user_id: string; diary_date: string; mood: MoodKey };

export async function fetchSpaceMoods(spaceId: string, from: string, to: string): Promise<SpaceMood[]> {
  const { data, error } = await supabase.rpc('space_moods', { p_space_id: spaceId, p_from: from, p_to: to });
  if (error) throw error;
  return ((data ?? []) as SpaceMood[]).filter((m) => isMoodKey(m.mood));
}

// ---------------------------------------------------------------------
// 表示用の小さな関数
// ---------------------------------------------------------------------

/** Date → 'YYYY-MM-DD'（端末の日付） */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

/** 今週（月曜はじまり）の 7 日分の 'YYYY-MM-DD'。weekOffset で前後の週 */
export function thisWeekKeys(today = new Date(), weekOffset = 0): string[] {
  const monday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - ((today.getDay() + 6) % 7) + weekOffset * 7,
  );
  return Array.from({ length: 7 }, (_, i) =>
    toDateKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)),
  );
}

/** 本文の最初の 1 行（空行は飛ばす） */
export function firstLine(body: string): string {
  return body.split('\n').find((line) => line.trim() !== '')?.trim() ?? '';
}

/** 見出しにする文字（タイトルがなければ本文の最初の行） */
export function documentHeadline(doc: Pick<Document, 'title' | 'body'>): string {
  return doc.title.trim() || firstLine(doc.body) || '（無題）';
}

/** 更新日時を「5分前」「昨日」「12/14（月）」のように短く表す */
export function formatUpdated(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (minutes < 1) return 'たった今';
  if (minutes < 60) return `${minutes}分前`;
  const dateKey = toDateKey(date);
  if (dateKey === toDateKey(now)) return `${Math.floor(minutes / 60)}時間前`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dateKey === toDateKey(yesterday)) return '昨日';
  const label = formatDate(dateKey);
  return date.getFullYear() === now.getFullYear() ? label : `${date.getFullYear()}/${label}`;
}

/** 'YYYY-MM-DD' → '12/16（水）'。今日・昨日はそう書く */
export function formatDiaryDate(key: string, today = todayKey()): string {
  if (key === today) return `今日・${formatDate(key)}`;
  const [y, m, d] = today.split('-').map(Number);
  if (key === toDateKey(new Date(y, m - 1, d - 1))) return `昨日・${formatDate(key)}`;
  const year = Number(key.slice(0, 4));
  return year === y ? formatDate(key) : `${year}/${formatDate(key)}`;
}

/** 日時を '12/16（水） 9:05' の形に */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return `${formatDate(toDateKey(date))} ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
}
