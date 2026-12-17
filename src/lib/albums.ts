import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useEffect, useMemo, useState } from 'react';

import { supabase } from './supabase';

const BUCKET = 'photos';

/** 大きい写真・一覧用の小さい写真の、長い辺の大きさ（px） */
const FULL_SIZE = 1600;
const THUMB_SIZE = 480;

/** 1 回に追加できる写真の枚数 */
export const MAX_PHOTOS_PER_UPLOAD = 20;

export type Album = {
  id: string;
  space_id: string;
  title: string;
  description: string;
  cover_photo_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type AlbumSummary = Album & {
  photo_count: number;
  cover_thumb_path: string | null;
  last_photo_at: string | null;
};

export type Photo = {
  id: string;
  album_id: string;
  space_id: string;
  storage_path: string;
  thumb_path: string;
  width: number | null;
  height: number | null;
  caption: string;
  taken_at: string | null;
  uploaded_by: string;
  created_at: string;
};

export type PhotoComment = {
  id: string;
  photo_id: string;
  user_id: string;
  body: string;
  created_at: string;
};

export type PhotoLike = { photo_id: string; user_id: string; created_at: string };

const ALBUM_COLUMNS = 'id, space_id, title, description, cover_photo_id, created_by, created_at, updated_at';
const PHOTO_COLUMNS =
  'id, album_id, space_id, storage_path, thumb_path, width, height, caption, taken_at, uploaded_by, created_at';

// ---------------------------------------------------------------------
// アルバム
// ---------------------------------------------------------------------
export async function fetchAlbums(spaceId: string): Promise<AlbumSummary[]> {
  const { data, error } = await supabase.rpc('list_albums', { p_space_id: spaceId });
  if (error) throw error;
  return ((data ?? []) as AlbumSummary[]).map((a) => ({ ...a, photo_count: Number(a.photo_count) }));
}

export async function fetchAlbum(albumId: string): Promise<Album> {
  const { data, error } = await supabase.from('albums').select(ALBUM_COLUMNS).eq('id', albumId).single();
  if (error) throw error;
  return data as Album;
}

export async function createAlbum(spaceId: string, title: string, description: string): Promise<Album> {
  const { data, error } = await supabase
    .from('albums')
    .insert({ space_id: spaceId, title: title.trim(), description: description.trim() })
    .select(ALBUM_COLUMNS)
    .single();
  if (error) throw error;
  return data as Album;
}

export async function updateAlbum(
  albumId: string,
  changes: Partial<Pick<Album, 'title' | 'description' | 'cover_photo_id'>>,
): Promise<void> {
  const { data, error } = await supabase.from('albums').update(changes).eq('id', albumId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('album_not_editable');
}

/** アルバムを削除する（中の写真ファイルも消す） */
export async function deleteAlbum(albumId: string): Promise<void> {
  const { data: photos, error } = await supabase
    .from('photos')
    .select('storage_path, thumb_path')
    .eq('album_id', albumId);
  if (error) throw error;
  const paths = (photos ?? []).flatMap((p) => [p.storage_path, p.thumb_path]);
  await removeFiles(paths);
  const { data, error: deleteError } = await supabase.from('albums').delete().eq('id', albumId).select('id');
  if (deleteError) throw deleteError;
  if (!data?.length) throw new Error('album_not_editable');
}

// ---------------------------------------------------------------------
// 写真
// ---------------------------------------------------------------------
export async function fetchPhotos(albumId: string): Promise<Photo[]> {
  const { data, error } = await supabase
    .from('photos')
    .select(PHOTO_COLUMNS)
    .eq('album_id', albumId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Photo[];
}

/** スペースの新しい写真（ホーム用） */
export async function fetchRecentPhotos(spaceId: string, limit = 8): Promise<Photo[]> {
  const { data, error } = await supabase
    .from('photos')
    .select(PHOTO_COLUMNS)
    .eq('space_id', spaceId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as Photo[];
}

export async function fetchPhoto(photoId: string): Promise<Photo> {
  const { data, error } = await supabase.from('photos').select(PHOTO_COLUMNS).eq('id', photoId).single();
  if (error) throw error;
  return data as Photo;
}

export async function updateCaption(photoId: string, caption: string): Promise<void> {
  const { data, error } = await supabase
    .from('photos')
    .update({ caption: caption.trim() })
    .eq('id', photoId)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('photo_not_editable');
}

export async function deletePhoto(photo: Photo): Promise<void> {
  await removeFiles([photo.storage_path, photo.thumb_path]);
  const { data, error } = await supabase.from('photos').delete().eq('id', photo.id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('photo_not_editable');
}

async function removeFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw error;
  }
}

// ---------------------------------------------------------------------
// 写真の追加（縮小 → アップロード → 記録）
// ---------------------------------------------------------------------
type Prepared = { full: ArrayBuffer; thumb: ArrayBuffer; width: number; height: number };

/** 写真を「長い辺 1600px」と「長い辺 480px」の JPEG にする */
async function prepareImage(uri: string): Promise<Prepared> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const { width, height } = original;

  const render = async (longest: number, compress: number) => {
    const context = ImageManipulator.manipulate(original);
    const scale = longest / Math.max(width, height);
    if (scale < 1) {
      // 縦横どちらも指定する（Web 版は片方だけだと縮小できないため）
      context.resize({ width: Math.round(width * scale), height: Math.round(height * scale) });
    }
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    return { buffer: base64ToArrayBuffer(saved.base64 ?? ''), width: saved.width, height: saved.height };
  };

  const full = await render(FULL_SIZE, 0.82);
  const thumb = await render(THUMB_SIZE, 0.7);
  return { full: full.buffer, thumb: thumb.buffer, width: full.width, height: full.height };
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** EXIF の撮影日時（'2026:12:16 10:00:00'）を ISO 形式にする */
function takenAt(asset: ImagePickerAsset): string | null {
  const raw = asset.exif?.DateTimeOriginal ?? asset.exif?.DateTime;
  if (typeof raw !== 'string') return null;
  const m = raw.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const date = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** 1 枚追加する。途中で失敗したら、上げたファイルを消す */
async function uploadOne(spaceId: string, albumId: string, asset: ImagePickerAsset): Promise<Photo> {
  const prepared = await prepareImage(asset.uri);
  const id = Crypto.randomUUID();
  const base = `${spaceId}/${albumId}/${id}`;
  const fullPath = `${base}.jpg`;
  const thumbPath = `${base}_thumb.jpg`;
  const storage = supabase.storage.from(BUCKET);

  const uploaded: string[] = [];
  try {
    for (const [path, body] of [
      [fullPath, prepared.full],
      [thumbPath, prepared.thumb],
    ] as const) {
      const { error } = await storage.upload(path, body, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      uploaded.push(path);
    }
    const { data, error } = await supabase
      .from('photos')
      .insert({
        id,
        album_id: albumId,
        width: prepared.width,
        height: prepared.height,
        taken_at: takenAt(asset),
        // 実際の値はデータベースが決める（ここは入力欄を埋めるためだけ）
        storage_path: fullPath,
        thumb_path: thumbPath,
        space_id: spaceId,
      })
      .select(PHOTO_COLUMNS)
      .single();
    if (error) throw error;
    return data as Photo;
  } catch (error) {
    if (uploaded.length) await storage.remove(uploaded).catch(() => undefined);
    throw error;
  }
}

export type UploadResult = { added: Photo[]; failed: number; firstError: unknown };

/** 選んだ写真を順番に追加する（進み具合を onProgress で知らせる） */
export async function uploadPhotos(
  spaceId: string,
  albumId: string,
  assets: ImagePickerAsset[],
  onProgress: (done: number, total: number) => void,
): Promise<UploadResult> {
  const added: Photo[] = [];
  let failed = 0;
  let firstError: unknown = null;
  onProgress(0, assets.length);
  for (const [index, asset] of assets.entries()) {
    try {
      added.push(await uploadOne(spaceId, albumId, asset));
    } catch (error) {
      failed += 1;
      firstError ??= error;
    }
    onProgress(index + 1, assets.length);
  }
  return { added, failed, firstError };
}

// ---------------------------------------------------------------------
// 写真を表示するための一時的な URL（1 時間有効。アプリの中で使い回す）
// ---------------------------------------------------------------------
const URL_LIFETIME = 60 * 60;
const urlCache = new Map<string, { url: string; expiresAt: number }>();

function cachedUrl(path: string): string | null {
  const hit = urlCache.get(path);
  // 期限の 5 分前までは使い回す
  return hit && hit.expiresAt - 5 * 60 * 1000 > Date.now() ? hit.url : null;
}

export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const missing: string[] = [];
  for (const path of new Set(paths)) {
    const url = cachedUrl(path);
    if (url) result[path] = url;
    else missing.push(path);
  }
  for (let i = 0; i < missing.length; i += 100) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(missing.slice(i, i + 100), URL_LIFETIME);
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

/** パスの一覧から表示用 URL を取ってくる。まだ無いものは undefined */
export function usePhotoUrls(paths: (string | null | undefined)[]): Record<string, string> {
  const key = paths.filter(Boolean).join('|');
  const wanted = useMemo(() => (key ? key.split('|') : []), [key]);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!wanted.length) return;
    let active = true;
    signedUrls(wanted)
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
// コメント・いいね
// ---------------------------------------------------------------------
export async function fetchComments(photoId: string): Promise<PhotoComment[]> {
  const { data, error } = await supabase
    .from('photo_comments')
    .select('id, photo_id, user_id, body, created_at')
    .eq('photo_id', photoId)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as PhotoComment[];
}

export async function addComment(photoId: string, body: string): Promise<void> {
  const { error } = await supabase.from('photo_comments').insert({ photo_id: photoId, body: body.trim() });
  if (error) throw error;
}

export async function deleteComment(commentId: string): Promise<void> {
  const { data, error } = await supabase.from('photo_comments').delete().eq('id', commentId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('comment_not_deletable');
}

export async function fetchLikes(photoIds: string[]): Promise<PhotoLike[]> {
  if (!photoIds.length) return [];
  const { data, error } = await supabase
    .from('photo_likes')
    .select('photo_id, user_id, created_at')
    .in('photo_id', photoIds)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as PhotoLike[];
}

export async function setLiked(photoId: string, userId: string, liked: boolean): Promise<void> {
  if (liked) {
    const { error } = await supabase.from('photo_likes').insert({ photo_id: photoId });
    // すでにいいね済み（二重押し）は成功とみなす
    if (error && error.code !== '23505') throw error;
  } else {
    const { error } = await supabase.from('photo_likes').delete().eq('photo_id', photoId).eq('user_id', userId);
    if (error) throw error;
  }
}

// ---------------------------------------------------------------------
// リアルタイム（スペースのアルバム・写真・コメント・いいね）
// ---------------------------------------------------------------------
export function subscribeToSpaceAlbums(spaceId: string, onChange: () => void): () => void {
  const filter = `space_id=eq.${spaceId}`;
  const channel = supabase.channel(`albums:${spaceId}:${Math.random().toString(36).slice(2)}`);
  for (const table of ['albums', 'photos', 'photo_comments', 'photo_likes']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, onChange);
  }
  channel.subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------
// 表示用
// ---------------------------------------------------------------------
/** '2026-12-16T...' → '2026/12/16' */
export function formatPhotoDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/** 「2026.12.17」の形の日付（等幅の英数字で小さく添える用） */
export function formatDotDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

/** コメントの時刻（今日なら時刻だけ） */
export function formatCommentTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return hm;
  return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
