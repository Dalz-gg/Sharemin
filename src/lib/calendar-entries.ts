/**
 * カレンダーに並べるもの（予定・記念日・TODO の期限・端末のカレンダーの予定）を
 * 1 つの形にそろえて、まとめて読み込む
 */
import { type CalendarSettings, resolveCalendarColor } from './calendar-settings';
import { type DeviceEvent, fetchDeviceEvents } from './device-calendar';
import {
  addDays,
  fetchOccurrences,
  formatTimeRange,
  formatYears,
  fromDateKey,
  startOfDay,
  toDateKey,
  type Occurrence,
} from './events';
import { supabase } from './supabase';

export type CalendarEntryKind = 'event' | 'anniversary' | 'todo' | 'wish' | 'device';

/** TODO・やりたいことのうち、期限があるもの */
export type DueItem = {
  id: string;
  title: string;
  due_date: string;
  /** 'HH:MM:SS'（時刻なしは null） */
  due_time: string | null;
  done: boolean;
  /** TODO の持ち主（やりたいことは null） */
  owner_id: string | null;
};

export type CalendarEntry = {
  key: string;
  kind: CalendarEntryKind;
  title: string;
  start: Date;
  end: Date | null;
  allDay: boolean;
  color: string;
  /** 一覧で 2 行目に出す説明（時刻・場所など） */
  detail: string;
  done: boolean;
  occurrence?: Occurrence;
  /** TODO・やりたいことの id */
  itemId?: string;
  device?: DeviceEvent;
};

/** 期限が from 〜 to（to は含まない）に入る TODO・やりたいこと */
async function fetchDueItems(
  table: 'todos' | 'wishes',
  spaceId: string,
  from: Date,
  to: Date,
): Promise<DueItem[]> {
  const columns = table === 'todos' ? 'id, title, due_date, due_time, done, owner_id' : 'id, title, due_date, due_time, done';
  const { data, error } = await supabase
    .from(table)
    .select(columns)
    .eq('space_id', spaceId)
    .gte('due_date', toDateKey(from))
    .lt('due_date', toDateKey(to));
  if (error) throw error;
  return ((data ?? []) as unknown as DueItem[]).map((item) => ({ ...item, owner_id: item.owner_id ?? null }));
}

/** 期限の日付と時刻 → Date */
function dueStart(item: DueItem): Date {
  const date = fromDateKey(item.due_date);
  if (item.due_time) {
    const [h, m] = item.due_time.split(':').map(Number);
    date.setHours(h, m);
  }
  return date;
}

/**
 * from 〜 to に入るものを、設定に合わせてまとめて読む
 * 端末のカレンダーが読めなくても、スペースの予定は出します（warning に理由を入れます）。
 */
export async function fetchCalendarEntries(
  spaceId: string,
  from: Date,
  to: Date,
  settings: CalendarSettings,
  themeColor: string,
  userId: string,
): Promise<{ entries: CalendarEntry[]; warning: string | null }> {
  const [occurrences, todos, wishes, device] = await Promise.all([
    fetchOccurrences(spaceId, from, to),
    // TODO の機能はなくなったので読まない（リスト担当）
    Promise.resolve([] as Awaited<ReturnType<typeof fetchDueItems>>),
    settings.showWishes ? fetchDueItems('wishes', spaceId, from, to) : Promise.resolve([]),
    settings.showDeviceEvents
      ? fetchDeviceEvents(settings.deviceCalendarIds, from, to).then(
          (events) => ({ events, warning: null as string | null }),
          () => ({ events: [] as DeviceEvent[], warning: '端末のカレンダーを読み込めませんでした。' }),
        )
      : Promise.resolve({ events: [] as DeviceEvent[], warning: null }),
  ]);

  const eventColor = resolveCalendarColor(settings.eventColor, themeColor);
  const anniversaryColor = resolveCalendarColor(settings.anniversaryColor, themeColor);
  const todoColor = resolveCalendarColor(settings.todoColor, themeColor);
  const wishColor = resolveCalendarColor(settings.wishColor, themeColor);
  const entries: CalendarEntry[] = [];

  for (const o of occurrences) {
    if (o.event.kind === 'anniversary' && !settings.showAnniversaries) continue;
    entries.push({
      key: `e:${o.key}`,
      kind: o.event.kind,
      title: o.event.title,
      start: o.start,
      end: o.end,
      allDay: o.event.all_day,
      color: o.event.kind === 'anniversary' ? anniversaryColor : eventColor,
      detail: [formatTimeRange(o), formatYears(o), o.event.location].filter(Boolean).join('・'),
      done: false,
      occurrence: o,
    });
  }

  const dueEntries = [
    ...todos
      .filter((t) => !settings.onlyMyTodos || t.owner_id === userId)
      .map((item) => ({ item, kind: 'todo' as const, color: todoColor, label: 'TODO' })),
    ...wishes.map((item) => ({ item, kind: 'wish' as const, color: wishColor, label: 'やりたいこと' })),
  ];
  for (const { item, kind, color, label } of dueEntries) {
    if (item.done && !settings.showDoneTodos) continue;
    const start = dueStart(item);
    entries.push({
      key: `${kind}:${item.id}`,
      kind,
      title: item.title,
      start,
      end: null,
      allDay: !item.due_time,
      color,
      detail: [item.due_time ? `${item.due_time.slice(0, 5)}まで` : null, item.done ? `${label}・完了` : `${label}の期限`]
        .filter(Boolean)
        .join('・'),
      done: item.done,
      itemId: item.id,
    });
  }

  for (const e of device.events) {
    entries.push({
      key: `d:${e.id}:${e.start.getTime()}`,
      kind: 'device',
      title: e.title,
      start: e.start,
      end: e.end,
      allDay: e.allDay,
      color: e.color ?? eventColor,
      detail: [e.calendarTitle, e.location].filter(Boolean).join('・'),
      done: false,
      device: e,
    });
  }

  return { entries: entries.sort(compareEntries), warning: device.warning };
}

/** 並べる順：終日のもの → 時刻の早い順 → 名前順 */
export function compareEntries(a: CalendarEntry, b: CalendarEntry): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title);
}

/** その予定が出る日の 'YYYY-MM-DD'（何日かにまたがる予定は、すべての日） */
export function entryDayKeys(entry: CalendarEntry): string[] {
  const first = startOfDay(entry.start);
  if (!entry.end || entry.end <= entry.start) return [toDateKey(first)];
  // ちょうど 0:00 に終わるものは、その日には出さない
  const lastMoment = new Date(entry.end.getTime() - 1);
  const keys: string[] = [];
  for (let d = first; d <= lastMoment && keys.length < 62; d = addDays(d, 1)) keys.push(toDateKey(d));
  return keys.length ? keys : [toDateKey(first)];
}

/** 日ごとに分ける */
export function groupByDay(entries: CalendarEntry[]): Map<string, CalendarEntry[]> {
  const map = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    for (const key of entryDayKeys(entry)) {
      const list = map.get(key);
      if (list) list.push(entry);
      else map.set(key, [entry]);
    }
  }
  return map;
}

/** 時刻つきで、何日かにまたがらない予定か（週・日の表示で時間の欄に置けるもの） */
export function isTimedSingleDay(entry: CalendarEntry): boolean {
  return !entry.allDay && entryDayKeys(entry).length === 1;
}
