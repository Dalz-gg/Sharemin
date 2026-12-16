/**
 * リスト（やりたいこと・TODO）で共通に使う型と、表示用の小さな関数
 * やりたいことは wishes.ts、TODO は todos.ts にあります。
 */

/** 公開範囲（予定・ノートでも使っています） */
export type Visibility = 'space' | 'private';

/** リストのタブ */
export type ListTab = 'wish' | 'todo';

// ---------------------------------------------------------------------
// 日付・時刻
// ---------------------------------------------------------------------
/** Date → '2026-12-24' */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** '2026-12-24' → '12/24（木）'（ノート・日付の欄でも使っています） */
export function formatDate(date: string | null): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  const weekday = ['日', '月', '火', '水', '木', '金', '土'][new Date(y, m - 1, d).getDay()];
  return `${m}/${d}（${weekday}）`;
}

/** formatDate に、今年でなければ年を付けたもの（'2027/1/5（火）'） */
export function formatDateWithYear(date: string | null): string {
  if (!date) return '';
  const y = Number(date.slice(0, 4));
  return y !== new Date().getFullYear() ? `${y}/${formatDate(date)}` : formatDate(date);
}

/** '18:30:00' → '18:30' */
export function formatTime(time: string | null): string {
  if (!time) return '';
  const [h, m] = time.split(':');
  return `${Number(h)}:${m}`;
}

/** 期限を過ぎているか（時刻があれば時刻まで見る） */
export function isOverdue(date: string | null, time: string | null = null): boolean {
  if (!date) return false;
  const now = new Date();
  const today = toDateKey(now);
  if (date !== today) return date < today;
  if (!time) return false;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m < now.getHours() * 60 + now.getMinutes();
}

/** 期限まであと何日か（今日 = 0、過ぎていればマイナス） */
export function daysUntil(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}

/** 期限の表示（'12/24（木） 18:30'・'今日'・'明日' など） */
export function formatDue(date: string | null, time: string | null): string {
  if (!date) return '';
  const days = daysUntil(date);
  const day = days === 0 ? '今日' : days === 1 ? '明日' : formatDateWithYear(date);
  return time ? `${day} ${formatTime(time)}` : day;
}

/** 期限の日時（時刻がなければその日の 0:00） */
export function dueDateTime(date: string, time: string | null): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = (time ?? '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
}

export function formatPrice(price: number | null): string {
  return price === null ? '' : `¥${price.toLocaleString('ja-JP')}`;
}

/** '2026-12-16T…' → '12/16 10:05'（今日なら時刻だけ） */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return hm;
  const year = d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}/` : '';
  return `${year}${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}

// ---------------------------------------------------------------------
// 通知（期限の何分前か）
// ---------------------------------------------------------------------
export type ReminderOption = { value: number | null; label: string };

/** 時刻なし（その日の 0:00 が基準） */
export const DayReminders: ReminderOption[] = [
  { value: null, label: 'なし' },
  { value: -540, label: '当日の朝9時' },
  { value: 900, label: '前日の朝9時' },
  { value: 7 * 1440 - 540, label: '1週間前の朝9時' },
];

/** 時刻あり */
export const TimeReminders: ReminderOption[] = [
  { value: null, label: 'なし' },
  { value: 0, label: 'ちょうど' },
  { value: 10, label: '10分前' },
  { value: 60, label: '1時間前' },
  { value: 1440, label: '1日前' },
];

export function reminderOptions(hasTime: boolean): ReminderOption[] {
  return hasTime ? TimeReminders : DayReminders;
}

export function reminderLabel(remindBefore: number | null, hasTime: boolean): string {
  const found = reminderOptions(hasTime).find((o) => o.value === remindBefore);
  if (found) return found.label;
  return remindBefore === null ? 'なし' : `${remindBefore}分前`;
}

/** 時刻のあり・なしを切り替えたときに、近い選択肢に合わせる */
export function adjustReminder(remindBefore: number | null, hasTime: boolean): number | null {
  if (remindBefore === null) return null;
  if (reminderOptions(hasTime).some((o) => o.value === remindBefore)) return remindBefore;
  return hasTime ? 0 : -540;
}

/** URL として使えるか */
export function isWebUrl(url: string): boolean {
  return /^https?:\/\/\S+$/i.test(url.trim());
}
