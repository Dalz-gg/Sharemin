/**
 * ノートに貼る写真（端末から選ぶ・アルバムから選ぶ）
 * 端末の写真は小さくしてから Storage の「スペースID/notes/」に保存します
 * （ルールは 0008_notes_board.sql）。アルバムの写真は、そのままパスを使います。
 */
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { Photo } from './albums';
import type { PhotoRef } from './note-design';
import { supabase } from './supabase';

const BUCKET = 'photos';
const FULL_SIZE = 1600;
const THUMB_SIZE = 480;

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function render(uri: string, longest: number, compress: number) {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(original);
  const scale = longest / Math.max(original.width, original.height);
  if (scale < 1) {
    // 縦横どちらも指定する（Web 版は片方だけだと縮小できないため）
    context.resize({ width: Math.round(original.width * scale), height: Math.round(original.height * scale) });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
  return { buffer: base64ToArrayBuffer(saved.base64 ?? ''), width: saved.width, height: saved.height };
}

/** 1 枚を小さくして保存し、ノートで使う形にして返す */
async function uploadNotePhoto(spaceId: string, uri: string): Promise<PhotoRef> {
  const full = await render(uri, FULL_SIZE, 0.82);
  const thumb = await render(uri, THUMB_SIZE, 0.7);
  const id = Crypto.randomUUID();
  const path = `${spaceId}/notes/${id}.jpg`;
  const thumbPath = `${spaceId}/notes/${id}_thumb.jpg`;
  const storage = supabase.storage.from(BUCKET);
  const { error } = await storage.upload(path, full.buffer, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  const { error: thumbError } = await storage.upload(thumbPath, thumb.buffer, { contentType: 'image/jpeg', upsert: false });
  if (thumbError) {
    await storage.remove([path]).catch(() => undefined);
    throw thumbError;
  }
  return { path, thumb: thumbPath, w: full.width, h: full.height };
}

export type NotePhotoResult = { added: PhotoRef[]; failed: number; firstError: unknown; canceled: boolean };

/** 端末から写真を選んで保存する（limit 枚まで） */
export async function pickNotePhotos(
  spaceId: string,
  limit: number,
  onProgress: (done: number, total: number) => void,
): Promise<NotePhotoResult> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: limit > 1,
    selectionLimit: Math.max(1, limit),
    orderedSelection: true,
    quality: 1,
  });
  if (result.canceled || !result.assets?.length) return { added: [], failed: 0, firstError: null, canceled: true };
  const assets = result.assets.filter((a) => a.type !== 'video').slice(0, Math.max(1, limit));
  const added: PhotoRef[] = [];
  let failed = 0;
  let firstError: unknown = null;
  onProgress(0, assets.length);
  for (const [index, asset] of assets.entries()) {
    try {
      added.push(await uploadNotePhoto(spaceId, asset.uri));
    } catch (error) {
      failed += 1;
      firstError ??= error;
    }
    onProgress(index + 1, assets.length);
  }
  return { added, failed, firstError, canceled: false };
}

/** アルバムの写真をノートで使う形にする */
export function albumPhotoRef(photo: Photo): PhotoRef {
  return {
    path: photo.storage_path,
    thumb: photo.thumb_path,
    w: photo.width ?? undefined,
    h: photo.height ?? undefined,
  };
}

/** ノートのために上げた写真ファイルを消す（アルバムの写真は消さない） */
export async function removeNotePhotos(paths: string[]): Promise<void> {
  const own = paths.filter((p) => p.split('/')[1] === 'notes');
  if (!own.length) return;
  await supabase.storage.from(BUCKET).remove(own);
}
