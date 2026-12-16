/**
 * やりたいこと（スペースのみんなで共有するカード）
 */
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useState } from 'react';

import type { IconName } from '@/components/ui';

import { supabase } from './supabase';

export type WishCategory =
  | 'do'
  | 'buy'
  | 'go'
  | 'eat'
  | 'read'
  | 'watch'
  | 'listen'
  | 'quit'
  | 'celebrate'
  | 'custom';

/** 種類ごとの名前とアイコン */
export const WishCategories: Record<WishCategory, { label: string; icon: IconName; placeholder: string }> = {
  do: { label: 'やりたい', icon: 'sparkles-outline', placeholder: '例：みんなでキャンプ' },
  buy: { label: '買いたい', icon: 'bag-handle-outline', placeholder: '例：おそろいのマグカップ' },
  go: { label: '行きたい', icon: 'navigate-outline', placeholder: '例：伏見稲荷大社' },
  eat: { label: '食べたい', icon: 'restaurant-outline', placeholder: '例：本場のたこ焼き' },
  read: { label: '読みたい', icon: 'book-outline', placeholder: '例：話題の小説' },
  watch: { label: '観たい', icon: 'film-outline', placeholder: '例：新作の映画' },
  listen: { label: '聴きたい', icon: 'headset-outline', placeholder: '例：好きなバンドのライブ' },
  quit: { label: 'やめたい', icon: 'hand-left-outline', placeholder: '例：夜ふかし' },
  celebrate: { label: '祝いたい', icon: 'gift-outline', placeholder: '例：記念日のお祝い' },
  custom: { label: '○○たい', icon: 'create-outline', placeholder: '例：海で泳ぐ' },
};

export const WishCategoryOrder: WishCategory[] = [
  'do',
  'buy',
  'go',
  'eat',
  'read',
  'watch',
  'listen',
  'quit',
  'celebrate',
  'custom',
];

export type Wish = {
  id: string;
  space_id: string;
  category: WishCategory;
  custom_label: string;
  title: string;
  note: string;
  url: string;
  place_name: string;
  place_address: string;
  price: number | null;
  cover_path: string | null;
  due_date: string | null;
  due_time: string | null;
  someday: boolean;
  remind_before: number | null;
  done: boolean;
  done_at: string | null;
  done_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

/** 種類の表示名（○○たい は自分で付けた名前） */
export function categoryLabel(wish: Pick<Wish, 'category' | 'custom_label'>): string {
  if (wish.category === 'custom') return wish.custom_label.trim() || WishCategories.custom.label;
  return WishCategories[wish.category].label;
}

export async function fetchWishes(spaceId: string): Promise<Wish[]> {
  const { data, error } = await supabase
    .from('wishes')
    .select('*')
    .eq('space_id', spaceId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Wish[];
}

export async function fetchWish(wishId: string): Promise<Wish | null> {
  const { data, error } = await supabase.from('wishes').select('*').eq('id', wishId).maybeSingle();
  if (error) throw error;
  return data as Wish | null;
}

export type WishValues = Pick<
  Wish,
  | 'category'
  | 'custom_label'
  | 'title'
  | 'note'
  | 'url'
  | 'place_name'
  | 'place_address'
  | 'price'
  | 'due_date'
  | 'due_time'
  | 'someday'
  | 'remind_before'
>;

export async function createWish(spaceId: string, values: WishValues): Promise<Wish> {
  const { data, error } = await supabase
    .from('wishes')
    .insert({ space_id: spaceId, ...values })
    .select('*')
    .single();
  if (error) throw error;
  return data as Wish;
}

export async function updateWish(wishId: string, values: Partial<WishValues & { done: boolean }>) {
  const { data, error } = await supabase.from('wishes').update(values).eq('id', wishId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('wish_not_found');
}

export async function deleteWish(wish: Wish) {
  const photos = await fetchWishPhotos(wish.id).catch(() => [] as WishPhoto[]);
  const { data, error } = await supabase.from('wishes').delete().eq('id', wish.id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('wish_not_deletable');
  const paths = new Set(photos.map((p) => p.path));
  if (wish.cover_path) paths.add(wish.cover_path);
  for (const path of paths) await removeCover(path);
}

// ---------------------------------------------------------------------
// 写真（何枚でも。1 枚目が表紙になる。表紙はデータベースが自動でそろえる）
// ---------------------------------------------------------------------
/** 1 つのやりたいことに付けられる写真の枚数 */
export const MAX_WISH_PHOTOS = 10;

export type WishPhoto = { id: string; wish_id: string; path: string; position: number; created_at: string };

export async function fetchWishPhotos(wishId: string): Promise<WishPhoto[]> {
  const { data, error } = await supabase
    .from('wish_photos')
    .select('id, wish_id, path, position, created_at')
    .eq('wish_id', wishId)
    .order('position')
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as WishPhoto[];
}

/** 編集中の写真（保存済みのもの・新しく選んだもの） */
export type PhotoDraft =
  | { key: string; kind: 'saved'; id: string; path: string }
  | { key: string; kind: 'new'; uri: string };

/**
 * 写真を、画面で並べた順に保存する
 * 新しい写真を上げ → 追加 → 並び順を直し → 外した写真を消す
 */
export async function saveWishPhotos(
  spaceId: string,
  wishId: string,
  drafts: PhotoDraft[],
  removed: { id: string; path: string }[],
  onProgress?: (done: number, total: number) => void,
) {
  const fresh = drafts.filter((d) => d.kind === 'new');
  let uploaded = 0;
  onProgress?.(0, fresh.length);

  const rows: { wish_id: string; path: string; position: number }[] = [];
  const updates: { id: string; position: number }[] = [];
  for (const [index, draft] of drafts.entries()) {
    if (draft.kind === 'new') {
      const path = await uploadCover(spaceId, draft.uri);
      rows.push({ wish_id: wishId, path, position: index });
      uploaded += 1;
      onProgress?.(uploaded, fresh.length);
    } else {
      updates.push({ id: draft.id, position: index });
    }
  }

  if (rows.length) {
    const { error } = await supabase.from('wish_photos').insert(rows);
    if (error) {
      for (const row of rows) await removeCover(row.path);
      throw error;
    }
  }
  for (const update of updates) {
    const { error } = await supabase.from('wish_photos').update({ position: update.position }).eq('id', update.id);
    if (error) throw error;
  }
  if (removed.length) {
    const { error } = await supabase
      .from('wish_photos')
      .delete()
      .in(
        'id',
        removed.map((r) => r.id),
      );
    if (error) throw error;
    for (const r of removed) await removeCover(r.path);
  }
}

export function subscribeToWishes(spaceId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`wishes:${spaceId}:${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'wishes', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'wish_photos', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------
// 表紙の画像（Storage の wish-covers。非公開なので、見るときは一時的な URL を使う）
// ---------------------------------------------------------------------
const BUCKET = 'wish-covers';
const COVER_SIZE = 1400;

/** 画像を小さくして上げる。戻り値はファイルの名前 */
export async function uploadCover(spaceId: string, uri: string): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(original);
  const scale = COVER_SIZE / Math.max(original.width, original.height);
  if (scale < 1) {
    context.resize({ width: Math.round(original.width * scale), height: Math.round(original.height * scale) });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  const binary = atob(saved.base64 ?? '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  const path = `${spaceId}/${Crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes.buffer, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

/** 表紙のファイルを消す（消せなくても続ける） */
export async function removeCover(path: string) {
  await supabase.storage
    .from(BUCKET)
    .remove([path])
    .catch(() => undefined);
}

const URL_LIFETIME = 60 * 60;
const urlCache = new Map<string, { url: string; expiresAt: number }>();

async function coverUrls(paths: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const missing: string[] = [];
  for (const path of new Set(paths)) {
    const hit = urlCache.get(path);
    if (hit && hit.expiresAt - 5 * 60 * 1000 > Date.now()) result[path] = hit.url;
    else missing.push(path);
  }
  if (missing.length) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(missing, URL_LIFETIME);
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

/** 表紙のファイル名の一覧から、表示用の URL を取ってくる */
export function useCoverUrls(paths: (string | null | undefined)[]): Record<string, string> {
  const key = paths.filter(Boolean).join('|');
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!key) return;
    let active = true;
    coverUrls(key.split('|'))
      .then((found) => {
        if (active) setUrls((current) => ({ ...current, ...found }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [key]);

  return urls;
}

// ---------------------------------------------------------------------
// 地図
// ---------------------------------------------------------------------
/** 地図で探す言葉（住所があれば住所、なければ場所の名前） */
export function mapQuery(wish: Pick<Wish, 'place_name' | 'place_address'>): string {
  return [wish.place_name.trim(), wish.place_address.trim()].filter(Boolean).join(' ');
}

/**
 * 埋め込み用の Google マップの URL（API キーは不要）
 * maps.google.com だと www.google.com へ転送されるので、はじめから www.google.com を使う
 */
export function mapEmbedUrl(query: string): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&hl=ja&z=15&output=embed`;
}

/** Google マップのアプリ・サイトで開く URL */
export function mapOpenUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
