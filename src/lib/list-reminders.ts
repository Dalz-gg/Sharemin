/**
 * やりたいこと・TODO のリマインダー（この端末だけのローカル通知）
 * ・やりたいこと：スペースのみんなで共有なので、メンバー全員の端末で通知する
 * ・TODO：自分の TODO だけ通知する
 * カレンダーの通知（reminders.ts）とは目印を分けているので、お互いに消し合いません。
 * Web では何もしません（list-reminders.web.ts）。
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { dueDateTime, formatDue } from './lists';
import { supabase } from './supabase';

const PREFIX = 'sharemin-list:';
const CHANNEL_ID = 'list-reminders';
/** iPhone は予約できる通知が全部で 64 件まで（カレンダーが 40 件使う）なので、20 件まで */
const MAX_SCHEDULED = 20;
const DAYS_AHEAD = 60;

type Reminder = { id: string; title: string; body: string; at: Date; data: Record<string, string> };

let running: Promise<void> = Promise.resolve();

/** このアプリが予約したリストの通知を消して、これから先の分を予約し直す */
export function syncListReminders(): Promise<void> {
  running = running.then(syncNow, syncNow);
  return running;
}

async function syncNow() {
  try {
    const permission = await Notifications.getPermissionsAsync();
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((request) => request.identifier.startsWith(PREFIX))
        .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
    );
    if (!permission.granted) return;

    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'リストのリマインダー',
        importance: AndroidImportance.HIGH,
      });
    }

    const [wishes, todos] = await Promise.all([
      supabase
        .from('wishes')
        .select('id, space_id, title, due_date, due_time, remind_before')
        .eq('done', false)
        .not('remind_before', 'is', null),
      supabase
        .from('todos')
        .select('id, space_id, title, due_date, due_time, remind_before')
        .eq('owner_id', userId)
        .eq('done', false)
        .not('remind_before', 'is', null),
    ]);
    if (wishes.error) throw wishes.error;
    if (todos.error) throw todos.error;

    const now = new Date();
    const limit = new Date(now.getTime() + DAYS_AHEAD * 86_400_000);
    const reminders: Reminder[] = [];
    for (const [kind, rows] of [
      ['wish', wishes.data ?? []],
      ['todo', todos.data ?? []],
    ] as const) {
      for (const row of rows) {
        if (!row.due_date || row.remind_before === null) continue;
        const at = new Date(dueDateTime(row.due_date, row.due_time).getTime() - row.remind_before * 60_000);
        if (at <= now || at > limit) continue;
        reminders.push({
          id: `${PREFIX}${kind}:${row.id}`,
          title: row.title,
          body: `${kind === 'wish' ? 'やりたいこと' : 'TODO'}・期限 ${formatDue(row.due_date, row.due_time)}`,
          at,
          data: { spaceId: row.space_id, [kind === 'wish' ? 'wishId' : 'todoId']: row.id },
        });
      }
    }

    reminders.sort((a, b) => a.at.getTime() - b.at.getTime());
    for (const r of reminders.slice(0, MAX_SCHEDULED)) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: r.data },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL_ID },
      });
    }
  } catch (e) {
    // 通知の予約に失敗しても、アプリの操作は止めない
    console.warn('リストのリマインダーの予約に失敗しました', e);
  }
}
