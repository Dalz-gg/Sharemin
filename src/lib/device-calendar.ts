/**
 * 端末のカレンダー（iPhone なら iCloud・Google など、端末に登録してあるもの）を読む
 * 読むだけで、端末のカレンダーを書き換えることはしません。
 * Expo Go では使えません（開発ビルドが必要）。Web では device-calendar.web.ts を使います。
 */
import { isRunningInExpoGo } from 'expo';
import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';

export type DeviceCalendarSupport = 'ok' | 'expo-go' | 'web';

export type DeviceCalendarInfo = {
  id: string;
  title: string;
  color: string | null;
  /** 「iCloud」「Gmail」など、どのアカウントのカレンダーか */
  sourceName: string;
};

export type DeviceEvent = {
  id: string;
  calendarId: string;
  calendarTitle: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string;
  notes: string;
  color: string | null;
};

export function deviceCalendarSupport(): DeviceCalendarSupport {
  return isRunningInExpoGo() ? 'expo-go' : 'ok';
}

/** すでに読んでよいと許可されているか（ここでは確認画面を出さない） */
export async function hasDeviceCalendarPermission(): Promise<boolean> {
  if (deviceCalendarSupport() !== 'ok') return false;
  try {
    return (await Calendar.getCalendarPermissions()).granted;
  } catch {
    return false;
  }
}

/** 読んでよいかをたずねる。許可されたら true */
export async function requestDeviceCalendarPermission(): Promise<boolean> {
  if (deviceCalendarSupport() !== 'ok') return false;
  try {
    return (await Calendar.requestCalendarPermissions()).granted;
  } catch {
    return false;
  }
}

/** 端末にあるカレンダーの一覧（予定用のものだけ） */
export async function listDeviceCalendars(): Promise<DeviceCalendarInfo[]> {
  const calendars = await Calendar.getCalendars(Platform.OS === 'ios' ? Calendar.EntityTypes.EVENT : undefined);
  return calendars
    .map((c) => ({ id: c.id, title: c.title, color: c.color ?? null, sourceName: c.source?.name ?? '' }))
    .sort((a, b) => a.sourceName.localeCompare(b.sourceName) || a.title.localeCompare(b.title));
}

/**
 * from 〜 to の端末の予定
 * calendarIds が null なら、すべてのカレンダーから読みます。
 */
export async function fetchDeviceEvents(calendarIds: string[] | null, from: Date, to: Date): Promise<DeviceEvent[]> {
  if (!(await hasDeviceCalendarPermission())) return [];
  const calendars = await listDeviceCalendars();
  const targets = calendarIds ? calendars.filter((c) => calendarIds.includes(c.id)) : calendars;
  if (targets.length === 0) return [];
  const byId = new Map(targets.map((c) => [c.id, c]));

  const events = await Calendar.listEvents(
    targets.map((c) => c.id),
    from,
    to,
  );
  return events.map((e) => {
    const calendar = byId.get(e.calendarId);
    return {
      id: e.id,
      calendarId: e.calendarId,
      calendarTitle: calendar?.title ?? '',
      title: e.title || '（タイトルなし）',
      start: new Date(e.startDate),
      end: new Date(e.endDate),
      allDay: Boolean(e.allDay),
      location: e.location ?? '',
      notes: e.notes ?? '',
      color: calendar?.color ?? null,
    };
  });
}
