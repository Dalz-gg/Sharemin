import { supabase } from './supabase';

export type ConversationKind = 'space' | 'dm';

export type Conversation = {
  id: string;
  space_id: string;
  kind: ConversationKind;
  dm_key: string | null;
  created_at: string;
};

/** トーク一覧の 1 行 */
export type ConversationSummary = {
  conversation_id: string;
  kind: ConversationKind;
  /** DM の相手（グループトークは null） */
  other_user_id: string | null;
  last_message_id: string | null;
  last_body: string | null;
  last_sender_id: string | null;
  last_created_at: string | null;
  last_deleted: boolean | null;
  unread_count: number;
};

export type Message = {
  id: string;
  conversation_id: string;
  space_id: string;
  sender_id: string;
  body: string;
  image_path: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
};

export type ReadState = {
  user_id: string;
  last_read_at: string | null;
};

/** 1 回に読み込むメッセージの数 */
export const MESSAGE_PAGE_SIZE = 50;
/** 1 通の最大文字数 */
export const MESSAGE_MAX_LENGTH = 2000;

const MESSAGE_COLUMNS =
  'id, conversation_id, space_id, sender_id, body, image_path, created_at, edited_at, deleted_at';

/** スペースの中の自分のトーク一覧（グループトークが先頭） */
export async function fetchConversations(spaceId: string): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.rpc('list_my_conversations', { p_space_id: spaceId });
  if (error) throw error;
  return (data ?? []) as ConversationSummary[];
}

export async function fetchConversation(conversationId: string): Promise<Conversation | null> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id, space_id, kind, dm_key, created_at')
    .eq('id', conversationId)
    .maybeSingle();
  if (error) throw error;
  return data as Conversation | null;
}

/** スペースのグループトーク（なければ作る） */
export async function getSpaceConversation(spaceId: string): Promise<Conversation> {
  const { data, error } = await supabase.rpc('get_space_conversation', { p_space_id: spaceId });
  if (error) throw error;
  return data as Conversation;
}

/** メンバーとの DM（なければ作る） */
export async function getOrCreateDm(spaceId: string, otherUserId: string): Promise<Conversation> {
  const { data, error } = await supabase.rpc('get_or_create_dm', {
    p_space_id: spaceId,
    p_other_user_id: otherUserId,
  });
  if (error) throw error;
  return data as Conversation;
}

/** DM の参加者（2 人）を返す */
export async function fetchReadStates(conversationId: string): Promise<ReadState[]> {
  const { data, error } = await supabase
    .from('conversation_members')
    .select('user_id, last_read_at')
    .eq('conversation_id', conversationId);
  if (error) throw error;
  return (data ?? []) as ReadState[];
}

/** 「ここまで読んだ」にする */
export async function markConversationRead(conversationId: string) {
  const { error } = await supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId });
  if (error) throw error;
}

/**
 * メッセージを新しい方から MESSAGE_PAGE_SIZE 件読み込み、古い順に並べて返す。
 * before を渡すと、それより前のメッセージ（さらに昔の分）を読み込む。
 */
export async function fetchMessages(conversationId: string, before?: string): Promise<Message[]> {
  let query = supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(MESSAGE_PAGE_SIZE);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as Message[]).reverse();
}

export async function sendMessage(conversationId: string, body: string, userId: string): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    // 送った人・スペースはデータベースで自動的に正しい値になる
    .insert({ conversation_id: conversationId, body, sender_id: userId })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) throw error;
  return data as Message;
}

/** 送ったメッセージを取り消す（本文は消え、「取り消しました」と表示される） */
export async function deleteMessage(messageId: string) {
  const { error } = await supabase
    .from('messages')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', messageId);
  if (error) throw error;
}

/** 古い順に並んだ一覧に、メッセージを足す・置き換える */
export function upsertMessage(list: Message[], message: Message): Message[] {
  if (list.some((m) => m.id === message.id)) {
    return list.map((m) => (m.id === message.id ? message : m));
  }
  const next = [...list, message];
  next.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return next;
}

// ---------------------------------------------------------------------
// リアルタイム更新
// ---------------------------------------------------------------------
function channelName(prefix: string, id: string) {
  return `${prefix}:${id}:${Math.random().toString(36).slice(2)}`;
}

/** スペースのどこかのトークにメッセージが来たら onChange を呼ぶ（トーク一覧の更新用） */
export function subscribeToSpaceMessages(spaceId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(channelName('talk', spaceId))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * 1 つのトークを見張る。
 * onMessage：新しいメッセージ・取り消し・修正があったとき
 * onRead：だれかが既読にしたとき
 */
export function subscribeToConversation(
  conversationId: string,
  handlers: { onMessage: (message: Message) => void; onRead: () => void },
): () => void {
  const channel = supabase
    .channel(channelName('chat', conversationId))
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => handlers.onMessage(payload.new as Message),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
      (payload) => handlers.onMessage(payload.new as Message),
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'conversation_members',
        filter: `conversation_id=eq.${conversationId}`,
      },
      handlers.onRead,
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------
// 表示用の小さな関数
// ---------------------------------------------------------------------
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** '2026-12-16T09:05:00Z' → '18:05'（端末の時刻で） */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 日付の区切り：今日・昨日・12月14日（日）・2025年12月14日（日） */
export function formatDayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (sameDay(d, now)) return '今日';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return '昨日';
  const md = `${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAYS[d.getDay()]}）`;
  return d.getFullYear() === now.getFullYear() ? md : `${d.getFullYear()}年${md}`;
}

/** トーク一覧の時刻：今日なら時刻、昨日なら「昨日」、それより前は日付 */
export function formatListTime(iso: string | null, now = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (sameDay(d, now)) return formatTime(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return '昨日';
  return d.getFullYear() === now.getFullYear()
    ? `${d.getMonth() + 1}/${d.getDate()}`
    : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/** 2 つの時刻が別の日か（日付の区切りを出すかどうか） */
export function isDifferentDay(a: string, b: string): boolean {
  return !sameDay(new Date(a), new Date(b));
}
