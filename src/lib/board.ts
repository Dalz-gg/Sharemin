/**
 * メモのホワイトボード
 *   ・付箋 … documents の memo。位置・色・大きさは content に入れる
 *   ・手書きの線 … board_strokes
 *   ・動かしている最中の付箋の位置は、Realtime の broadcast でほかの人にすぐ届ける
 * 位置はボードの幅を 1 としたときの割合です（縦は BOARD_MIN_HEIGHT 以上、のびる）。
 */
import type { Document } from './documents';
import { supabase } from './supabase';

export const BOARD_MIN_HEIGHT = 1.5;

export const StickyColors = {
  yellow: { label: 'きいろ', color: '#FBEFA4' },
  pink: { label: 'ピンク', color: '#F8D3DC' },
  blue: { label: 'みずいろ', color: '#CFE3F7' },
  green: { label: 'みどり', color: '#D3EDCB' },
  purple: { label: 'むらさき', color: '#E2D9F5' },
  orange: { label: 'オレンジ', color: '#FBDDBF' },
  white: { label: 'しろ', color: '#FFFFFF' },
} as const;

export type StickyColor = keyof typeof StickyColors;
export const StickyColorOrder = Object.keys(StickyColors) as StickyColor[];

export const StickySizes = { s: 0.3, m: 0.4, l: 0.52 } as const;
export type StickySize = keyof typeof StickySizes;

export const PenColors = ['#2F3238', '#D9534F', '#3E7BD6', '#3E9E6A', '#E39A2D', '#8C6BC8'] as const;
export const PenWidths = { thin: 0.005, normal: 0.009, bold: 0.016 } as const;
export type PenWidth = keyof typeof PenWidths;

export type Sticky = { x: number; y: number; color: StickyColor; size: StickySize };

/** 付箋の位置と見た目（まだ置かれていない昔のメモは、順番に並べる） */
export function stickyOf(doc: Document, index: number): Sticky {
  const c = (doc.content ?? {}) as Record<string, unknown>;
  const fallbackX = 0.05 + (index % 2) * 0.48;
  const fallbackY = 0.05 + Math.floor(index / 2) * 0.46;
  const num = (v: unknown, fallback: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : fallback;
  return {
    x: num(c.x, fallbackX, 0.95),
    y: num(c.y, fallbackY, 50),
    color: typeof c.color === 'string' && c.color in StickyColors ? (c.color as StickyColor) : 'yellow',
    size: c.size === 's' || c.size === 'l' ? c.size : 'm',
  };
}

export function stickyContent(sticky: Sticky): Record<string, unknown> {
  return {
    x: Math.round(sticky.x * 1000) / 1000,
    y: Math.round(sticky.y * 1000) / 1000,
    color: sticky.color,
    size: sticky.size,
  };
}

// ---------------------------------------------------------------------
// 手書きの線
// ---------------------------------------------------------------------
export type Stroke = {
  id: string;
  space_id: string;
  points: number[];
  color: string;
  width: number;
  created_by: string;
  created_at: string;
};

const STROKE_COLUMNS = 'id, space_id, points, color, width, created_by, created_at';

export async function fetchStrokes(spaceId: string): Promise<Stroke[]> {
  const { data, error } = await supabase
    .from('board_strokes')
    .select(STROKE_COLUMNS)
    .eq('space_id', spaceId)
    .order('created_at')
    .limit(2000);
  if (error) throw error;
  return (data ?? []) as Stroke[];
}

export async function addStroke(spaceId: string, points: number[], color: string, width: number): Promise<Stroke> {
  const { data, error } = await supabase
    .from('board_strokes')
    .insert({ space_id: spaceId, points, color, width })
    .select(STROKE_COLUMNS)
    .single();
  if (error) throw error;
  return data as Stroke;
}

export async function deleteStrokes(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await supabase.from('board_strokes').delete().in('id', ids);
  if (error) throw error;
}

export async function clearStrokes(spaceId: string): Promise<void> {
  const { error } = await supabase.from('board_strokes').delete().eq('space_id', spaceId);
  if (error) throw error;
}

/** 点の列を SVG の線にする */
export function strokePath(points: number[], scale: number): string {
  if (points.length < 2) return '';
  let d = `M${(points[0] * scale).toFixed(1)} ${(points[1] * scale).toFixed(1)}`;
  if (points.length === 2) d += ` L${(points[0] * scale + 0.1).toFixed(1)} ${(points[1] * scale).toFixed(1)}`;
  for (let i = 2; i < points.length; i += 2) d += ` L${(points[i] * scale).toFixed(1)} ${(points[i + 1] * scale).toFixed(1)}`;
  return d;
}

// ---------------------------------------------------------------------
// リアルタイム
// ---------------------------------------------------------------------
export type BoardMove = { id: string; x: number; y: number };

export type BoardChannel = {
  /** 付箋を動かしている最中の位置を、ほかの人に送る */
  sendMove: (move: BoardMove) => void;
  /** 動かし終わった（保存した）ことを知らせる */
  sendDrop: (id: string) => void;
  close: () => void;
};

/**
 * 手書きの線の変化と、ほかの人が付箋を動かしている最中の位置を受け取る
 */
export function openBoardChannel(
  spaceId: string,
  handlers: { onStrokesChange: () => void; onMove: (move: BoardMove) => void; onDrop: (id: string) => void },
): BoardChannel {
  const channel = supabase
    .channel(`board:${spaceId}`, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: 'move' }, ({ payload }) => {
      const move = payload as BoardMove;
      if (move && typeof move.id === 'string') handlers.onMove(move);
    })
    .on('broadcast', { event: 'drop' }, ({ payload }) => {
      const id = (payload as { id?: unknown })?.id;
      if (typeof id === 'string') handlers.onDrop(id);
    })
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'board_strokes', filter: `space_id=eq.${spaceId}` },
      handlers.onStrokesChange,
    )
    // 削除の知らせは絞り込みができないので、すべて受け取って読み直す
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'board_strokes' }, handlers.onStrokesChange)
    .subscribe();

  let last = 0;
  return {
    sendMove: (move) => {
      const now = Date.now();
      if (now - last < 60) return;
      last = now;
      channel.send({ type: 'broadcast', event: 'move', payload: move }).catch(() => undefined);
    },
    sendDrop: (id) => {
      channel.send({ type: 'broadcast', event: 'drop', payload: { id } }).catch(() => undefined);
    },
    close: () => {
      supabase.removeChannel(channel);
    },
  };
}
