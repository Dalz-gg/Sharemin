import { sessionStorage } from './session-storage';

/** 端末だけに保存する設定（テーマなど）の読み書き */
export function readPreference(key: string): string | null {
  try {
    return sessionStorage?.getItem(`sharemin.${key}`) ?? null;
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string) {
  try {
    sessionStorage?.setItem(`sharemin.${key}`, value);
  } catch {
    // 保存できなくてもアプリは動くので無視する
  }
}
