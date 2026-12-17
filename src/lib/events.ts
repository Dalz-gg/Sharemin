import type { IconName } from '@/components/ui';

import type { Visibility } from './lists';
import { supabase } from './supabase';

export type EventKind = 'event' | 'anniversary';
export type EventRepeat = 'none' | 'yearly';

/** 予定・記念日の種類ごとの名前とアイコン */
export const EventKinds: Record<EventKind, { label: string; icon: IconName; placeholder: string }> = {
  event: { label: '予定', icon: 'calendar-outline', placeholder: '例：映画を観に行く' },
  anniversary: { label: '記念日', icon: 'heart-outline', placeholder: '例：ゆうきの誕生日' },
};

export type SpaceEvent = {
  id: string;
  space_id: string;
  kind: EventKind;
  title: string;
  note: string;
  location: string;
  /** ISO 形式の日時（終日のときは、その日の 0:00） */
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  repeat: EventRepeat;
  /** 何分前に知らせるか（null：知らせない。終日は 0:00 が基準なので -540 は当日の朝 9 時） */
  remind_before: number | null;
  visibility: Visibility;
  created_by: string;
  created_at: string;
  updated_at: string;
};

/** カレンダーに並べる「1 回分」の予定（毎年くり返す記念日は、年ごとに 1 つずつ作る） */
export type Occurrence = {
  /** 予定の id と開始時刻を組み合わせた、画面の key 用の文字列 */
  key: string;
  event: SpaceEvent;
  start: Date;
  end: Date | null;
  /** 'YYYY-MM-DD'（その日の欄に点を付けるのに使う） */
  dateKey: string;
  /** 毎年の記念日の、何年目か（最初の年は 0） */
  years: number | null;
};

const EVENT_COLUMNS =
  'id, space_id, kind, title, note, location, starts_at, ends_at, all_day, repeat, remind_before, visibility, created_by, created_at, updated_at';

// ---------------------------------------------------------------------
// 読み込み・作成・変更・削除
// ---------------------------------------------------------------------

/**
 * from 〜 to（to は含まない）に入る予定を、くり返しを広げた形で返す
 * 毎年の記念日は、昔に作ったものもこの期間に入る年の分を作って並べます。
 */
export async function fetchOccurrences(spaceId: string, from: Date, to: Date): Promise<Occurrence[]> {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('space_id', spaceId)
    .lt('starts_at', to.toISOString())
    .or(`repeat.eq.yearly,starts_at.gte.${from.toISOString()}`)
    .order('starts_at', { ascending: true });
  if (error) throw error;
  return expandOccurrences((data ?? []) as SpaceEvent[], from, to);
}

/** その月のカレンダーに出す予定（前後の月の日も表に出るので、表の範囲で読む） */
export function fetchMonth(spaceId: string, year: number, month: number) {
  const days = monthGrid(year, month);
  return fetchOccurrences(spaceId, days[0], addDays(days[days.length - 1], 1));
}

/** 今日から先の、近い予定・記念日（1 年先まで） */
export async function fetchUpcoming(spaceId: string, limit: number): Promise<Occurrence[]> {
  const today = startOfDay(new Date());
  const all = await fetchOccurrences(spaceId, today, addDays(today, 366));
  const now = Date.now();
  // 今日の予定のうち、時刻つきで終わったものは外す
  return all.filter((o) => o.event.all_day || (o.end ?? o.start).getTime() >= now).slice(0, limit);
}

export async function fetchEvent(eventId: string): Promise<SpaceEvent | null> {
  const { data, error } = await supabase.from('events').select(EVENT_COLUMNS).eq('id', eventId).maybeSingle();
  if (error) throw error;
  return data as SpaceEvent | null;
}

export type EventValues = Pick<
  SpaceEvent,
  'kind' | 'title' | 'note' | 'location' | 'starts_at' | 'ends_at' | 'all_day' | 'repeat' | 'remind_before' | 'visibility'
>;

export async function createEvent(spaceId: string, userId: string, values: EventValues): Promise<SpaceEvent> {
  const { data, error } = await supabase
    .from('events')
    .insert({ ...values, space_id: spaceId, created_by: userId })
    .select(EVENT_COLUMNS)
    .single();
  if (error) throw error;
  return data as SpaceEvent;
}

// 権限がないと、エラーにならず「0 件変更」になるので、変更できた件数を確かめる
export async function updateEvent(eventId: string, values: EventValues) {
  const { data, error } = await supabase.from('events').update(values).eq('id', eventId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('event_not_editable');
}

export async function deleteEvent(eventId: string) {
  const { data, error } = await supabase.from('events').delete().eq('id', eventId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('event_not_editable');
}

/** 予定を名前・場所・メモでさがす（新しい順に 50 件まで） */
export async function searchEvents(spaceId: string, query: string): Promise<Occurrence[]> {
  // 検索の書き方で特別な意味をもつ記号は、空白にしておく
  const q = query.trim().replace(/[%_,()*\\]/g, ' ');
  if (!q) return [];
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('space_id', spaceId)
    .or(`title.ilike.%${q}%,location.ilike.%${q}%,note.ilike.%${q}%`)
    .order('starts_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return ((data ?? []) as SpaceEvent[]).map((event) =>
    makeOccurrence(event, new Date(event.starts_at), event.ends_at ? new Date(event.ends_at) : null, null),
  );
}

/** リマインダーを予約するための、見られる予定すべて（どのスペースでも。通知がある予定だけ） */
export async function fetchEventsWithReminders(): Promise<SpaceEvent[]> {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .not('remind_before', 'is', null)
    .order('starts_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as SpaceEvent[];
}

/**
 * スペースの予定に変更があったら onChange を呼ぶ（友達の追加・変更をすぐ反映する）
 * 戻り値の関数を呼ぶと、見張るのをやめます。
 */
export function subscribeToSpaceEvents(spaceId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`events:${spaceId}:${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'events', filter: `space_id=eq.${spaceId}` },
      onChange,
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------
// くり返しを広げる
// ---------------------------------------------------------------------

/** 予定を from 〜 to の「1 回分」の並びにする（開始が早い順） */
export function expandOccurrences(events: SpaceEvent[], from: Date, to: Date): Occurrence[] {
  const result: Occurrence[] = [];
  for (const event of events) {
    const start = new Date(event.starts_at);
    const end = event.ends_at ? new Date(event.ends_at) : null;
    if (event.repeat === 'yearly') {
      for (let year = from.getFullYear(); year <= to.getFullYear(); year++) {
        if (year < start.getFullYear()) continue;
        const occurrenceStart = inYear(start, year);
        if (occurrenceStart < from || occurrenceStart >= to) continue;
        const occurrenceEnd = end ? new Date(occurrenceStart.getTime() + (end.getTime() - start.getTime())) : null;
        result.push(makeOccurrence(event, occurrenceStart, occurrenceEnd, year - start.getFullYear()));
      }
    } else if (start < to && (end ?? start) >= from) {
      result.push(makeOccurrence(event, start, end, null));
    }
  }
  return result.sort((a, b) => a.start.getTime() - b.start.getTime() || a.event.title.localeCompare(b.event.title));
}

function makeOccurrence(event: SpaceEvent, start: Date, end: Date | null, years: number | null): Occurrence {
  return { key: `${event.id}:${start.getTime()}`, event, start, end, dateKey: toDateKey(start), years };
}

/** 同じ月日・時刻を別の年に移す（2/29 は、うるう年でなければ 2/28 にする） */
function inYear(date: Date, year: number): Date {
  const month = date.getMonth();
  let day = date.getDate();
  const lastDay = new Date(year, month + 1, 0).getDate();
  if (day > lastDay) day = lastDay;
  return new Date(year, month, day, date.getHours(), date.getMinutes());
}

// ---------------------------------------------------------------------
// 日付の小さな関数（すべて端末の時刻で計算します）
// ---------------------------------------------------------------------
export const Weekdays = ['日', '月', '火', '水', '木', '金', '土'] as const;

/** Date → 'YYYY-MM-DD' */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' → その日の 0:00 */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Date → 'HH:MM' */
export function toTimeKey(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' と 'HH:MM' を合わせた日時 */
export function combine(dateKey: string, timeKey: string | null): Date {
  const date = fromDateKey(dateKey);
  if (timeKey) {
    const [h, m] = timeKey.split(':').map(Number);
    date.setHours(h, m);
  }
  return date;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * 月のカレンダーの表に並べる日（前後の月の日も含めて、週の数 × 7 日）
 * month は 0〜11。weekStart は週の始まり（0：日曜 / 1：月曜）
 */
export function monthGrid(year: number, month: number, weekStart: 0 | 1 = 0): Date[] {
  const start = startOfWeek(new Date(year, month, 1), weekStart);
  const end = addDays(startOfWeek(new Date(year, month + 1, 0), weekStart), 6);
  const days: Date[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

/** その日を含む週の、始まりの日（weekStart：0 日曜 / 1 月曜） */
export function startOfWeek(date: Date, weekStart: 0 | 1 = 0): Date {
  const diff = (date.getDay() - weekStart + 7) % 7;
  return addDays(startOfDay(date), -diff);
}

/** 週の始まりに合わせた曜日の並び（Weekdays の番号＝getDay() の値） */
export function weekdayOrder(weekStart: 0 | 1 = 0): number[] {
  return [0, 1, 2, 3, 4, 5, 6].map((i) => (i + weekStart) % 7);
}

/** 今日から何日後か（今日は 0、昨日は -1） */
export function daysUntil(date: Date, today = new Date()): number {
  return Math.round((startOfDay(date).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

/** 「今日」「明日」「あと◯日」 */
export function formatDaysUntil(days: number): string {
  if (days === 0) return '今日';
  if (days === 1) return '明日';
  if (days < 0) return `${-days}日前`;
  return `あと${days}日`;
}

/** 12/24（木） */
export function formatDay(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}（${Weekdays[date.getDay()]}）`;
}

/** 2026年12月 */
export function formatMonth(year: number, month: number): string {
  return `${year}年${month + 1}月`;
}

/** 時刻の表示：「終日」「10:00」「10:00〜12:00」 */
export function formatTimeRange(occurrence: Pick<Occurrence, 'start' | 'end' | 'event'>): string {
  if (occurrence.event.all_day) return '終日';
  const start = toTimeKey(occurrence.start);
  return occurrence.end ? `${start}〜${toTimeKey(occurrence.end)}` : start;
}

/** 記念日の「◯周年」（最初の年や、くり返さないものは空） */
export function formatYears(occurrence: Occurrence): string {
  return occurrence.years ? `${occurrence.years}周年` : '';
}

// ---------------------------------------------------------------------
// リマインダーの選び方
// ---------------------------------------------------------------------
export type ReminderOption = { value: number | null; label: string };

/** 終日の予定・記念日（0:00 が基準） */
export const AllDayReminders: ReminderOption[] = [
  { value: null, label: 'なし' },
  { value: -540, label: '当日の朝9時' },
  { value: 900, label: '前日の朝9時' },
  { value: 7 * 1440 - 540, label: '1週間前の朝9時' },
];

/** 時刻つきの予定 */
export const TimedReminders: ReminderOption[] = [
  { value: null, label: 'なし' },
  { value: 0, label: '開始時刻' },
  { value: 10, label: '10分前' },
  { value: 60, label: '1時間前' },
  { value: 1440, label: '1日前' },
];

export function reminderLabel(event: Pick<SpaceEvent, 'all_day' | 'remind_before'>): string {
  const options = event.all_day ? AllDayReminders : TimedReminders;
  const found = options.find((o) => o.value === event.remind_before);
  if (found) return found.label;
  return event.remind_before === null ? 'なし' : `${event.remind_before}分前`;
}
