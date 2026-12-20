/**
 * アイコン写真（そのスペースでの自分の写真・スペースの写真）
 * Storage の「icons」（非公開）に、小さくしてから保存します（ルールは 0015）。
 * ファイル名は「スペースID/member/ユーザーID/ランダムなID.jpg」か
 * 「スペースID/space/ランダムなID.jpg」です。
 */
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

const BUCKET = 'icons';
const ICON_SIZE = 512;

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** 端末から写真を 1 枚選ぶ。選ばなかったら null */
export async function pickIconPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets.find((a) => a.type !== 'video');
  return asset?.uri ?? null;
}

/** 写真を小さくして上げる。戻り値はファイルの名前 */
async function uploadIcon(path: string, uri: string): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(original);
  const scale = ICON_SIZE / Math.max(original.width, original.height);
  if (scale < 1) {
    // 縦横どちらも指定する（Web 版は片方だけだと縮小できないため）
    context.resize({ width: Math.round(original.width * scale), height: Math.round(original.height * scale) });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, base64ToArrayBuffer(saved.base64 ?? ''), { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

/** そのスペースでの自分のアイコン写真を上げる */
export function uploadMemberIcon(spaceId: string, userId: string, uri: string): Promise<string> {
  return uploadIcon(`${spaceId}/member/${userId}/${Crypto.randomUUID()}.jpg`, uri);
}

/** スペースのアイコン写真を上げる（owner だけ） */
export function uploadSpaceIcon(spaceId: string, uri: string): Promise<string> {
  return uploadIcon(`${spaceId}/space/${Crypto.randomUUID()}.jpg`, uri);
}

/** アイコン写真のファイルを消す（消せなくても続ける） */
export async function removeIconFile(path: string | null | undefined) {
  if (!path) return;
  await supabase.storage
    .from(BUCKET)
    .remove([path])
    .catch(() => undefined);
}

const URL_LIFETIME = 60 * 60;
const urlCache = new Map<string, { url: string; expiresAt: number }>();

async function iconUrls(paths: string[]): Promise<Record<string, string>> {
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

/** アイコン写真のファイル名の一覧から、表示用の URL を取ってくる */
export function useIconUrls(paths: (string | null | undefined)[]): Record<string, string> {
  const key = paths.filter(Boolean).join('|');
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!key) return;
    let active = true;
    iconUrls(key.split('|'))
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
