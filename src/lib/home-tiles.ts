import { readPreference, writePreference } from './preferences';

/** ホームに置けるタイルの種類 */
export type HomeTileId =
  | 'today'
  | 'photo'
  | 'talk'
  | 'anniversary'
  | 'album'
  | 'wish'
  | 'memo'
  | 'note'
  | 'countdown';

export type HomeTileSize = 'wide' | 'square';

export const HomeTiles: Record<HomeTileId, { label: string; size: HomeTileSize }> = {
  today: { label: '今日の予定', size: 'wide' },
  photo: { label: '新しい写真', size: 'square' },
  talk: { label: 'トーク', size: 'square' },
  anniversary: { label: 'もうすぐの記念日', size: 'square' },
  note: { label: '最近のノート', size: 'square' },
  album: { label: 'アルバム', size: 'wide' },
  // ここから下は、はじめは出ず「追加できるタイル」から足すもの
  memo: { label: '最近のメモ', size: 'square' },
  wish: { label: 'やりたいこと', size: 'square' },
  countdown: { label: 'カウントダウン', size: 'square' },
};

/** はじめの並び：横長の「今日の予定」→ 正方形 4 つ → 横長のアルバム */
export const DEFAULT_HOME_TILES: HomeTileId[] = ['today', 'photo', 'talk', 'anniversary', 'note', 'album'];

const ALL = Object.keys(HomeTiles) as HomeTileId[];
const key = (spaceId: string) => `homeTiles.${spaceId}`;

/**
 * このスペースのホームに出すタイル（並び順のまま）。端末ごと・スペースごとに保存する。
 * 保存がない・壊れているときは、はじめの並びにもどす
 */
export function readHomeTiles(spaceId: string): HomeTileId[] {
  const raw = readPreference(key(spaceId));
  if (!raw) return DEFAULT_HOME_TILES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_HOME_TILES;
    const ids = parsed.filter((id): id is HomeTileId => ALL.includes(id as HomeTileId));
    return [...new Set(ids)];
  } catch {
    return DEFAULT_HOME_TILES;
  }
}

export function writeHomeTiles(spaceId: string, tiles: HomeTileId[]) {
  writePreference(key(spaceId), JSON.stringify(tiles));
}

/** ホームに出していないタイル（「追加できるタイル」に並べる） */
export function hiddenHomeTiles(tiles: HomeTileId[]): HomeTileId[] {
  return ALL.filter((id) => !tiles.includes(id));
}
