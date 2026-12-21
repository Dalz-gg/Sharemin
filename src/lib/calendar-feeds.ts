/**
 * 照会カレンダー（iCloud の公開カレンダー・Google の iCal リンクなど）
 *
 * リンクは登録した本人だけが読める（スペースの友達には見えない）。
 * 予定の中身は保存せず、Edge Function「calendar-feed」を通してそのつど読み込み、
 * この端末の中で .ics を読み解いて、カレンダーに重ねて出す。
 */
import ICAL from 'ical.js';

import type { DeviceEvent } from './device-calendar';
import { supabase } from './supabase';

export type CalendarFeed = {
  id: string;
  name: string;
  url: string;
  /** SpaceTones の key（null はテーマの色） */
  color: string | null;
  visible: boolean;
  created_at: string;
};

const COLUMNS = 'id, name, url, color, visible, created_at';

export async function fetchCalendarFeeds(): Promise<CalendarFeed[]> {
  const { data, error } = await supabase.from('calendar_feeds').select(COLUMNS).order('created_at');
  if (error) throw error;
  return (data ?? []) as CalendarFeed[];
}

/** 入力されたリンクを整える（前後の空白を消す。webcal:// / https:// 以外はエラー） */
export function normalizeFeedUrl(input: string): string {
  const url = input.trim();
  if (!/^(webcal|https):\/\/[^\s]+$/i.test(url)) {
    throw new Error('「webcal://」か「https://」で始まるリンクを貼り付けてください。');
  }
  return url;
}

export async function createCalendarFeed(values: { name: string; url: string; color: string | null }): Promise<CalendarFeed> {
  const { data, error } = await supabase
    .from('calendar_feeds')
    .insert({ name: values.name.trim(), url: normalizeFeedUrl(values.url), color: values.color })
    .select(COLUMNS)
    .single();
  if (error) throw error;
  clearFeedCache();
  return data as CalendarFeed;
}

export async function updateCalendarFeed(id: string, values: Partial<Pick<CalendarFeed, 'name' | 'color' | 'visible'>>) {
  const { error } = await supabase.from('calendar_feeds').update(values).eq('id', id);
  if (error) throw error;
  clearFeedCache();
}

export async function deleteCalendarFeed(id: string) {
  const { error } = await supabase.from('calendar_feeds').delete().eq('id', id);
  if (error) throw error;
  clearFeedCache(id);
}

// ---------------------------------------------------------------------
// 読み込み（同じカレンダーを何度も読まないよう、しばらく覚えておく）
// ---------------------------------------------------------------------
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; text: Promise<string> }>();

export function clearFeedCache(feedId?: string) {
  if (feedId) cache.delete(feedId);
  else cache.clear();
}

async function downloadFeed(feedId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('calendar-feed', { body: { feedId } });
  if (error) throw new Error(await explainFunctionError(error));
  return typeof data === 'string' ? data : String(data ?? '');
}

/** Edge Function のエラーを、どこを直せばよいかが分かる文にする */
async function explainFunctionError(error: Error): Promise<string> {
  const context = (error as { context?: Response }).context;
  const status = context && typeof context.status === 'number' ? context.status : null;
  let detail = '';
  if (context && typeof context.text === 'function') {
    const body = await context.text().catch(() => '');
    try {
      const json = JSON.parse(body);
      detail = String(json?.error ?? json?.message ?? json?.msg ?? '');
    } catch {
      detail = body.slice(0, 120);
    }
  }
  // 関数がつくった日本語のエラー（リンクが違う・iCloud が断った など）は、そのまま出す
  if (detail && /[ぁ-んァ-ン一-龥]/.test(detail)) return detail;

  if (error.name === 'FunctionsFetchError') {
    return 'Edge Function「calendar-feed」に届きませんでした。Supabase に calendar-feed が置かれているか、その設定の「Verify JWT」（JWT の確認）がオフになっているかを確かめてください。';
  }
  if (status === 404) {
    return 'Edge Function「calendar-feed」が見つかりません。Supabase の Edge Functions に、名前を calendar-feed にして置いてください。';
  }
  if (status === 401) {
    return 'Edge Function に入れませんでした（401）。calendar-feed の設定で「Verify JWT」（JWT の確認）をオフにしてください。';
  }
  return `照会カレンダーを読み込めませんでした（${status ?? error.name}${detail ? `：${detail}` : ''}）。`;
}

function feedText(feedId: string): Promise<string> {
  const hit = cache.get(feedId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.text;
  const text = downloadFeed(feedId);
  cache.set(feedId, { at: Date.now(), text });
  // 失敗したものは覚えない（次に開いたときにもう一度読む）
  text.catch(() => cache.delete(feedId));
  return text;
}

// ---------------------------------------------------------------------
// .ics を読み解いて、from 〜 to の予定にする
// ---------------------------------------------------------------------
/** くり返しの予定を展開する回数の上限（毎日の予定が何年も続く場合に止めるため） */
const MAX_STEPS = 3000;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function parseFeed(ics: string, feed: Pick<CalendarFeed, 'id' | 'name'>, color: string | null, from: Date, to: Date): DeviceEvent[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  // そのカレンダーに入っているタイムゾーンを登録する（日本時間など）
  for (const tz of root.getAllSubcomponents('vtimezone')) {
    const zone = new ICAL.Timezone(tz);
    if (zone.tzid && !ICAL.TimezoneService.has(zone.tzid)) ICAL.TimezoneService.register(zone);
  }

  const vevents = root.getAllSubcomponents('vevent');
  const masters = new Map<string, ICAL.Event>();
  const exceptions: ICAL.Event[] = [];
  for (const v of vevents) {
    const event = new ICAL.Event(v);
    if (event.isRecurrenceException()) exceptions.push(event);
    else masters.set(event.uid, event);
  }
  // 1 回だけ時間を変えた予定などを、もとのくり返しに結びつける
  for (const ex of exceptions) {
    const master = masters.get(ex.uid);
    if (master) master.relateException(ex);
  }

  const out: DeviceEvent[] = [];
  const push = (event: ICAL.Event, start: ICAL.Time, end: ICAL.Time, occurrenceKey: string) => {
    const s = start.toJSDate();
    const e = end.toJSDate();
    if (e <= from && !(start.isDate && s >= from)) return;
    if (s >= to) return;
    out.push({
      id: `feed:${feed.id}:${event.uid}:${occurrenceKey}`,
      calendarId: feed.id,
      calendarTitle: feed.name,
      title: text(event.summary) || '（タイトルなし）',
      start: s,
      end: e > s ? e : s,
      allDay: start.isDate,
      location: text(event.location),
      notes: text(event.description),
      color,
    });
  };

  for (const event of masters.values()) {
    try {
      if (!event.isRecurring()) {
        const end = event.endDate ?? event.startDate;
        push(event, event.startDate, end, event.startDate.toString());
        continue;
      }
      const it = event.iterator();
      for (let i = 0, next = it.next(); next && i < MAX_STEPS; i++, next = it.next()) {
        if (next.toJSDate() >= to) break;
        const detail = event.getOccurrenceDetails(next);
        push(detail.item, detail.startDate, detail.endDate, next.toString());
      }
    } catch {
      // 読み解けない予定は飛ばす（ほかの予定は出す）
    }
  }
  return out;
}

/** 表示するカレンダーすべての from 〜 to の予定。読めなかったカレンダーの名前も返す */
export async function fetchFeedEvents(
  from: Date,
  to: Date,
  colorOf: (feed: CalendarFeed) => string,
): Promise<{ events: DeviceEvent[]; failed: string[] }> {
  const feeds = (await fetchCalendarFeeds()).filter((f) => f.visible);
  const results = await Promise.all(
    feeds.map(async (feed) => {
      try {
        return { events: parseFeed(await feedText(feed.id), feed, colorOf(feed), from, to), failed: null };
      } catch {
        return { events: [] as DeviceEvent[], failed: feed.name };
      }
    }),
  );
  return {
    events: results.flatMap((r) => r.events),
    failed: results.map((r) => r.failed).filter((x): x is string => Boolean(x)),
  };
}

/** 登録したときに、読み込めるか確かめる（読めなければエラー） */
export async function testCalendarFeed(feed: CalendarFeed): Promise<number> {
  clearFeedCache(feed.id);
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 3, 1);
  return parseFeed(await feedText(feed.id), feed, null, from, to).length;
}
