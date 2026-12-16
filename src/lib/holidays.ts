/**
 * 日本の祝日（インターネットを使わず、決まりから計算します）
 * 振替休日・国民の休日・2020/2021 年の東京オリンピックの移動にも対応しています。
 * 春分の日・秋分の日は計算で出すので、2099 年までが対象です。
 */
import { toDateKey } from './events';

const cache = new Map<number, Map<string, string>>();

/** その日の祝日の名前（祝日でなければ null） */
export function holidayName(date: Date): string | null {
  return holidaysOf(date.getFullYear()).get(toDateKey(date)) ?? null;
}

/** 'YYYY-MM-DD' で祝日の名前をさがす */
export function holidayNameByKey(dateKey: string): string | null {
  return holidaysOf(Number(dateKey.slice(0, 4))).get(dateKey) ?? null;
}

function holidaysOf(year: number): Map<string, string> {
  const cached = cache.get(year);
  if (cached) return cached;

  const list = new Map<string, string>();
  const add = (month: number, day: number, name: string) => list.set(toDateKey(new Date(year, month - 1, day)), name);
  /** その月の第 n 月曜日 */
  const nthMonday = (month: number, n: number) => {
    const first = new Date(year, month - 1, 1).getDay();
    return 1 + ((8 - first) % 7) + (n - 1) * 7;
  };

  add(1, 1, '元日');
  add(1, nthMonday(1, 2), '成人の日');
  add(2, 11, '建国記念の日');
  if (year >= 2020) add(2, 23, '天皇誕生日');
  add(3, equinoxDay(year, 20.8431), '春分の日');
  add(4, 29, '昭和の日');
  add(5, 3, '憲法記念日');
  add(5, 4, 'みどりの日');
  add(5, 5, 'こどもの日');

  if (year === 2020) {
    add(7, 23, '海の日');
    add(7, 24, 'スポーツの日');
    add(8, 10, '山の日');
  } else if (year === 2021) {
    add(7, 22, '海の日');
    add(7, 23, 'スポーツの日');
    add(8, 8, '山の日');
  } else {
    add(7, nthMonday(7, 3), '海の日');
    add(8, 11, '山の日');
    add(10, nthMonday(10, 2), 'スポーツの日');
  }

  add(9, nthMonday(9, 3), '敬老の日');
  add(9, equinoxDay(year, 23.2488), '秋分の日');
  add(11, 3, '文化の日');
  add(11, 23, '勤労感謝の日');

  // 国民の休日：祝日にはさまれた平日（9 月にときどきできる）
  for (const key of [...list.keys()]) {
    const [y, m, d] = key.split('-').map(Number);
    const next = new Date(y, m - 1, d + 1);
    const after = toDateKey(new Date(y, m - 1, d + 2));
    if (!list.has(toDateKey(next)) && list.has(after) && next.getDay() !== 0) {
      list.set(toDateKey(next), '国民の休日');
    }
  }

  // 振替休日：祝日が日曜なら、そのあと最初の祝日でない日が休み
  for (const key of [...list.keys()].sort()) {
    const [y, m, d] = key.split('-').map(Number);
    if (new Date(y, m - 1, d).getDay() !== 0) continue;
    let offset = 1;
    while (list.has(toDateKey(new Date(y, m - 1, d + offset)))) offset++;
    list.set(toDateKey(new Date(y, m - 1, d + offset)), '振替休日');
  }

  cache.set(year, list);
  return list;
}

/** 春分の日・秋分の日（1980〜2099 年の近似式） */
function equinoxDay(year: number, base: number): number {
  return Math.floor(base + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}
