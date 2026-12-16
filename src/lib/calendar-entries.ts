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

export type CalendarEntryKind = 'event' | 'anniversary' | 'todo' | 'device';

/** リストの項目のうち、期限があるもの */
export type TodoDue = {
  id: string;
  list_id: string;
  title: string;
  due_date: string;
  done: boolean;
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
  todo?: TodoDue;
  device?: DeviceEvent;
};

/** 期限が from 〜 to（to は含まない）に入る、リストの項目 */
export async function fetchTodoDues(spaceId: string, from: Date, to: Date): Promise<TodoDue[]> {
  const { data, error } = await supabase
    .from('list_items')
    .select('id, list_id, title, due_date, done')
    .eq('space_id', spaceId)
    .gte('due_date', toDateKey(from))
    .lt('due_date', toDateKey(to))
    .order('due_date', { ascending: true });
  if (error) throw error;
  return (data ?? []) as TodoDue[];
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
): Promise<{ entries: CalendarEntry[]; warning: string | null }> {
  const [occurrences, todos, device] = await Promise.all([
    fetchOccurrences(spaceId, from, to),
    settings.showTodos ? fetchTodoDues(spaceId, from, to) : Promise.resolve([]),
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

  for (const todo of todos) {
    if (todo.done && !settings.showDoneTodos) continue;
    entries.push({
      key: `t:${todo.id}`,
      kind: 'todo',
      title: todo.title,
      start: fromDateKey(todo.due_date),
      end: null,
      allDay: true,
      color: todoColor,
      detail: todo.done ? 'TODO・完了' : 'TODO の期限',
      done: todo.done,
      todo,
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
