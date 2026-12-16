/**
 * カレンダーの表示の設定（この端末だけに保存します）
 * 設定画面とカレンダーのタブの両方から使うので、小さな「入れ物」を作って共有します。
 */
import { useSyncExternalStore } from 'react';

import { SpaceTones } from '@/constants/theme';

import { readPreference, writePreference } from './preferences';

export type CalendarView = 'month' | 'week' | 'day';
export type CalendarTextSize = 'small' | 'medium' | 'large' | 'xlarge';
export type HourHeight = 'compact' | 'normal' | 'roomy';

/** 予定などに付ける色。'theme' はテーマのアクセントカラー、それ以外は SpaceTones の key */
export type CalendarColorKey = 'theme' | (typeof SpaceTones)[number]['key'];

export type CalendarSettings = {
  /** 最後に見ていた表示（次に開いたときもこの表示） */
  view: CalendarView;
  /** 週の始まり（1：月曜 / 0：日曜） */
  weekStart: 0 | 1;
  /** 土曜を青、日曜を赤にする */
  colorWeekends: boolean;
  /** 日本の祝日を赤くして、名前を出す */
  showHolidays: boolean;
  /** TODO の期限を出す */
  showTodos: boolean;
  /** 自分の TODO だけ出す（オフならメンバーみんなの、見られる TODO） */
  onlyMyTodos: boolean;
  /** やりたいことの期限を出す */
  showWishes: boolean;
  /** 完了した TODO・やりたいことも出す */
  showDoneTodos: boolean;
  /** 記念日を出す */
  showAnniversaries: boolean;
  /** 端末のカレンダー（iPhone なら iCloud など）の予定を出す */
  showDeviceEvents: boolean;
  /** 出す端末のカレンダーの id（null：すべて） */
  deviceCalendarIds: string[] | null;
  /** 月の表示で日付を押したとき：日の表示を開く / 下に一覧を出す */
  monthTap: 'day' | 'list';
  textSize: CalendarTextSize;
  eventColor: CalendarColorKey;
  anniversaryColor: CalendarColorKey;
  todoColor: CalendarColorKey;
  wishColor: CalendarColorKey;
  /** 週・日の表示で、最初に見せる時刻 */
  dayStartHour: number;
  hourHeight: HourHeight;
};

export const DefaultCalendarSettings: CalendarSettings = {
  view: 'month',
  weekStart: 1,
  colorWeekends: true,
  showHolidays: true,
  showTodos: true,
  onlyMyTodos: false,
  showWishes: true,
  showDoneTodos: false,
  showAnniversaries: true,
  showDeviceEvents: false,
  deviceCalendarIds: null,
  monthTap: 'day',
  textSize: 'medium',
  eventColor: 'theme',
  anniversaryColor: 'rose',
  todoColor: 'teal',
  wishColor: 'sand',
  dayStartHour: 8,
  hourHeight: 'normal',
};

/** 文字の大きさの倍率 */
export const TextScale: Record<CalendarTextSize, number> = {
  small: 0.85,
  medium: 1,
  large: 1.15,
  xlarge: 1.3,
};

/** 1 時間の高さ（週・日の表示） */
export const HourHeights: Record<HourHeight, number> = {
  compact: 40,
  normal: 52,
  roomy: 68,
};

/** 色の選びかた（テーマの色 + スペースの色と同じ落ち着いた 6 色） */
export const CalendarColorChoices: { key: CalendarColorKey; label: string }[] = [
  { key: 'theme', label: 'テーマの色' },
  ...SpaceTones.map((tone) => ({ key: tone.key, label: tone.label })),
];

/** 色の key → 実際の色 */
export function resolveCalendarColor(key: CalendarColorKey, themeColor: string): string {
  if (key === 'theme') return themeColor;
  return SpaceTones.find((tone) => tone.key === key)?.color ?? themeColor;
}

// ---------------------------------------------------------------------
// 保存と読み込み
// ---------------------------------------------------------------------
const KEY = 'calendarSettings';

function load(): CalendarSettings {
  const saved = readPreference(KEY);
  if (!saved) return DefaultCalendarSettings;
  try {
    // 新しく増えた設定は初期値で埋める
    return { ...DefaultCalendarSettings, ...(JSON.parse(saved) as Partial<CalendarSettings>) };
  } catch {
    return DefaultCalendarSettings;
  }
}

let current: CalendarSettings | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): CalendarSettings {
  if (!current) current = load();
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 設定を一部だけ変える */
export function updateCalendarSettings(changes: Partial<CalendarSettings>) {
  current = { ...getSnapshot(), ...changes };
  writePreference(KEY, JSON.stringify(current));
  listeners.forEach((listener) => listener());
}

/** 初期設定に戻す */
export function resetCalendarSettings() {
  updateCalendarSettings(DefaultCalendarSettings);
}

/** いまのカレンダーの設定（変わると画面も作り直されます） */
export function useCalendarSettings(): CalendarSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
