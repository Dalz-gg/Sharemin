/**
 * 予定のリマインダー（この端末だけのローカル通知）
 * サーバーからの通知（プッシュ通知）は使わないので、Expo Go でも動きます。
 * Web では何もしません（reminders.web.ts）。
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { addDays, expandOccurrences, fetchEventsWithReminders, formatTimeRange, startOfDay } from './events';

/** このアプリが予約した通知の目印（これで始まる通知だけを消す・作り直す） */
const PREFIX = 'sharemin-event:';
const CHANNEL_ID = 'reminders';
/** iPhone は予約できる通知が 64 件までなので、余裕をもって少なめにする */
const MAX_SCHEDULED = 40;
/** 何日先までの分を予約するか（カレンダーを開くたびに作り直すので、十分な長さ） */
const DAYS_AHEAD = 60;

// アプリを開いているときにも通知を出す
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '予定のリマインダー',
    importance: AndroidImportance.HIGH,
  });
}

/**
 * 通知を出してよいか確かめ、まだ聞いていなければ聞く（リマインダーを設定したときだけ呼ぶ）
 * 許可されていれば true
 */
export async function requestReminderPermission(): Promise<boolean> {
  try {
    // Android 13 以降は、チャンネルを作ってからでないと確認画面が出ない
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const next = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    return next.granted;
  } catch {
    return false;
  }
}

let running: Promise<void> = Promise.resolve();

/**
 * このアプリが予約した通知をすべて消して、これから先の分を予約し直す
 * 何度呼んでも大丈夫です（同時に呼ばれたら順番に実行します）。
 */
export function syncReminders(): Promise<void> {
  running = running.then(syncNow, syncNow);
  return running;
}

async function syncNow() {
  try {
    const permission = await Notifications.getPermissionsAsync();

    // 前に予約したものを消す
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((request) => request.identifier.startsWith(PREFIX))
        .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
    );

    // 許可がなければ予約しない（ここでは確認画面を出さない）
    if (!permission.granted) return;
    await ensureChannel();

    const now = new Date();
    const events = await fetchEventsWithReminders();
    // 通知は開始より前に出るので、少し先の予定まで広げてから、通知の時刻で絞る
    const occurrences = expandOccurrences(events, startOfDay(now), addDays(now, DAYS_AHEAD + 8));
    const upcoming = occurrences
      .map((o) => ({ occurrence: o, at: new Date(o.start.getTime() - (o.event.remind_before ?? 0) * 60_000) }))
      .filter(({ at }) => at > now && at < addDays(now, DAYS_AHEAD))
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, MAX_SCHEDULED);

    for (const { occurrence, at } of upcoming) {
      const { event, start } = occurrence;
      const when = `${start.getMonth() + 1}/${start.getDate()} ${formatTimeRange(occurrence)}`;
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIX}${occurrence.key}`,
        content: {
          title: event.title,
          body: [when, event.location].filter(Boolean).join('・'),
          data: { spaceId: event.space_id, eventId: event.id },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
      });
    }
  } catch (e) {
    // 通知の予約に失敗しても、アプリの操作は止めない
    console.warn('リマインダーの予約に失敗しました', e);
  }
}
