import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useMemo, useState } from 'react';

import type { IconName } from '@/components/ui';

import { useUserId } from './auth';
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
  /** 最後のメッセージが写真か */
  last_has_image: boolean | null;
  unread_count: number;
};

export type Message = {
  id: string;
  conversation_id: string;
  space_id: string;
  sender_id: string;
  body: string;
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
  /** 返信先のメッセージ */
  reply_to_id: string | null;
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
  'id, conversation_id, space_id, sender_id, body, image_path, image_width, image_height, reply_to_id, created_at, edited_at, deleted_at';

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

/** ID を指定してメッセージを読み込む（返信先が画面にまだ無いときに使う） */
export async function fetchMessagesByIds(ids: string[]): Promise<Message[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('messages').select(MESSAGE_COLUMNS).in('id', ids.slice(0, 100));
  if (error) throw error;
  return (data ?? []) as Message[];
}

/** 文字のメッセージを送る（replyToId を渡すと、そのメッセージへの返信になる） */
export async function sendMessage(
  conversationId: string,
  body: string,
  userId: string,
  replyToId: string | null = null,
): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    // 送った人・スペースはデータベースで自動的に正しい値になる
    .insert({ conversation_id: conversationId, body, sender_id: userId, reply_to_id: replyToId })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) throw error;
  return data as Message;
}

/** 送ったメッセージの文を直す（「編集済み」と表示される） */
export async function editMessage(messageId: string, body: string): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .update({ body })
    .eq('id', messageId)
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) throw error;
  return data as Message;
}

/** 送ったメッセージを取り消す（本文・写真・リアクションは消え、「取り消しました」と表示される） */
export async function deleteMessage(message: Pick<Message, 'id' | 'image_path'>) {
  const { error } = await supabase
    .from('messages')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', message.id);
  if (error) throw error;
  // 写真のファイルも消す（消せなくても、取り消しはできているので続ける）
  if (message.image_path) {
    await supabase.storage
      .from(PHOTO_BUCKET)
      .remove([message.image_path])
      .catch(() => undefined);
  }
}

// ---------------------------------------------------------------------
// 写真（Storage の chat-photos。非公開なので、見るときは一時的な URL を使う）
// ---------------------------------------------------------------------
const PHOTO_BUCKET = 'chat-photos';
/** 長い辺をこの大きさまで小さくしてから送る（通信量の節約） */
const PHOTO_SIZE = 1600;
/** 1 回に送れる写真の数 */
export const MAX_PHOTOS_PER_SEND = 10;

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** 写真を 1 枚送る。メッセージの記録に失敗したら、上げたファイルを消す */
export async function sendPhoto(
  spaceId: string,
  conversationId: string,
  uri: string,
  userId: string,
  replyToId: string | null = null,
): Promise<Message> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(original);
  const scale = PHOTO_SIZE / Math.max(original.width, original.height);
  if (scale < 1) {
    // 縦横どちらも指定する（Web 版は片方だけだと縮小できないため）
    context.resize({ width: Math.round(original.width * scale), height: Math.round(original.height * scale) });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });

  const path = `${spaceId}/${conversationId}/${Crypto.randomUUID()}.jpg`;
  const storage = supabase.storage.from(PHOTO_BUCKET);
  const { error: uploadError } = await storage.upload(path, base64ToArrayBuffer(saved.base64 ?? ''), {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (uploadError) throw uploadError;

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: userId,
      body: '',
      image_path: path,
      image_width: saved.width,
      image_height: saved.height,
      reply_to_id: replyToId,
    })
    .select(MESSAGE_COLUMNS)
    .single();
  if (error) {
    await storage.remove([path]).catch(() => undefined);
    throw error;
  }
  return data as Message;
}

const URL_LIFETIME = 60 * 60;
const urlCache = new Map<string, { url: string; expiresAt: number }>();

async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const missing: string[] = [];
  for (const path of new Set(paths)) {
    const hit = urlCache.get(path);
    // 期限の 5 分前までは使い回す
    if (hit && hit.expiresAt - 5 * 60 * 1000 > Date.now()) result[path] = hit.url;
    else missing.push(path);
  }
  for (let i = 0; i < missing.length; i += 100) {
    const { data, error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(missing.slice(i, i + 100), URL_LIFETIME);
    if (error) throw error;
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) {
        urlCache.set(item.path, { url: item.signedUrl, expiresAt: Date.now() + URL_LIFETIME * 1000 });
        result[item.path] = item.signedUrl;
      }
    }
  }
  return result;
}

/** 写真のファイル名の一覧から、表示用の URL を取ってくる。まだ無いものは undefined */
export function useChatPhotoUrls(paths: (string | null | undefined)[]): Record<string, string> {
  const key = paths.filter(Boolean).join('|');
  const wanted = useMemo(() => (key ? key.split('|') : []), [key]);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!wanted.length) return;
    let active = true;
    photoUrls(wanted)
      .then((found) => {
        if (active) setUrls((current) => ({ ...current, ...found }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [wanted]);

  return urls;
}

// ---------------------------------------------------------------------
// リアクション（1 つのメッセージに 1 人 1 つ。アイコンで気持ちを付ける）
// ---------------------------------------------------------------------
export type ReactionKind = 'heart' | 'thumbs-up' | 'happy' | 'sad' | 'star' | 'check';

export const Reactions: { kind: ReactionKind; icon: IconName; label: string }[] = [
  { kind: 'heart', icon: 'heart-outline', label: 'すき' },
  { kind: 'thumbs-up', icon: 'thumbs-up-outline', label: 'いいね' },
  { kind: 'happy', icon: 'happy-outline', label: 'うれしい' },
  { kind: 'sad', icon: 'sad-outline', label: 'かなしい' },
  { kind: 'star', icon: 'star-outline', label: 'すごい' },
  { kind: 'check', icon: 'checkmark-circle-outline', label: 'りょうかい' },
];

export function reactionInfo(kind: ReactionKind) {
  return Reactions.find((r) => r.kind === kind) ?? Reactions[0];
}

export type MessageReaction = {
  message_id: string;
  user_id: string;
  reaction: ReactionKind;
};

/** メッセージに付いたリアクションを読み込む */
export async function fetchReactions(conversationId: string, messageIds: string[]): Promise<MessageReaction[]> {
  const result: MessageReaction[] = [];
  for (let i = 0; i < messageIds.length; i += 100) {
    const { data, error } = await supabase
      .from('message_reactions')
      .select('message_id, user_id, reaction')
      .eq('conversation_id', conversationId)
      .in('message_id', messageIds.slice(i, i + 100));
    if (error) throw error;
    result.push(...((data ?? []) as MessageReaction[]));
  }
  return result;
}

/** 自分のリアクションを付ける・付け替える。null なら外す */
export async function setReaction(messageId: string, userId: string, reaction: ReactionKind | null) {
  if (reaction === null) {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('message_reactions')
    // トークはデータベースで自動的に正しい値になる
    .upsert({ message_id: messageId, user_id: userId, reaction }, { onConflict: 'message_id,user_id' });
  if (error) throw error;
}

/** リアクションの一覧に 1 件足す・置き換える・外す */
export function applyReaction(
  list: MessageReaction[],
  messageId: string,
  userId: string,
  reaction: ReactionKind | null,
): MessageReaction[] {
  const rest = list.filter((r) => !(r.message_id === messageId && r.user_id === userId));
  return reaction === null ? rest : [...rest, { message_id: messageId, user_id: userId, reaction }];
}

/** 一覧やお知らせに出す、メッセージの短い説明 */
export function messagePreview(message: Pick<Message, 'body' | 'image_path' | 'deleted_at'>): string {
  if (message.deleted_at) return '取り消されたメッセージ';
  if (message.body) return message.body;
  return message.image_path ? '写真' : '';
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
 * onReaction：だれかがリアクションを付けた・付け替えた・外したとき（外したら null）
 */
export function subscribeToConversation(
  conversationId: string,
  handlers: {
    onMessage: (message: Message) => void;
    onRead: () => void;
    onReaction: (messageId: string, userId: string, reaction: ReactionKind | null) => void;
  },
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
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'message_reactions',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        const row = payload.new as MessageReaction;
        handlers.onReaction(row.message_id, row.user_id, row.reaction);
      },
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'message_reactions',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        const row = payload.new as MessageReaction;
        handlers.onReaction(row.message_id, row.user_id, row.reaction);
      },
    )
    // 外したときの知らせは絞り込めない（中身はメッセージと人の ID だけ）。
    // 画面に無いメッセージのものは、受け取った側で無視する
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, (payload) => {
      const row = payload.old as Partial<MessageReaction>;
      if (row.message_id && row.user_id) handlers.onReaction(row.message_id, row.user_id, null);
    })
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * スペースのトークの未読の数（全部のトークの合計）。下のタブのバッジに使う。
 * メッセージが届いたとき・自分が読んだときに、自動で数え直す。
 */
export function useTalkUnreadCount(spaceId: string): number {
  const userId = useUserId();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!spaceId || !userId) return;
    let active = true;
    const load = () => {
      fetchConversations(spaceId)
        .then((list) => {
          if (active) setCount(list.reduce((sum, c) => sum + (c.unread_count ?? 0), 0));
        })
        // 数えられなくても、アプリはそのまま使える
        .catch(() => undefined);
    };
    load();
    // 続けて届いたときに何度も数えないよう、少しまとめてから数え直す
    let timer: ReturnType<typeof setTimeout> | null = null;
    const reload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(load, 500);
    };
    const channel = supabase
      .channel(channelName('unread', spaceId))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `space_id=eq.${spaceId}` },
        reload,
      )
      // 自分がトークを読んだとき（既読の時刻が変わったとき）
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversation_members', filter: `user_id=eq.${userId}` },
        reload,
      )
      .subscribe();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [spaceId, userId]);

  return count;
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
