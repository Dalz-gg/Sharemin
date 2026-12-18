import { readPreference, writePreference } from './preferences';

const KEY = 'lastSpaceId';

/** 前回開いていたスペース（アプリを開いたとき、そのスペースから始める） */
export function readLastSpaceId(): string | null {
  return readPreference(KEY) || null;
}

export function writeLastSpaceId(spaceId: string) {
  writePreference(KEY, spaceId);
}

/** スペースから抜けた・消えたときに忘れる */
export function clearLastSpaceId(spaceId?: string) {
  if (spaceId && readLastSpaceId() !== spaceId) return;
  writePreference(KEY, '');
}
