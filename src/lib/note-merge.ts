/**
 * ノートの共同編集：同じノートをほかの人が先に保存していたとき、変更をまとめる（3 者マージ）
 *
 *   base   … 自分が編集を始めたときのページ
 *   mine   … 自分が編集したページ
 *   theirs … いまサーバーにあるページ（ほかの人の保存が入っている）
 *
 * ページ単位・シール（飾り）単位で比べて、自分が変えたところは自分のものを、
 * 自分が触っていないところはほかの人のものを使います。
 * 同じページの同じ項目（背景・文字・同じシール など）を両方が変えたときだけ、あとから保存した人（自分）の変更が残ります。
 */
import type { DecoItem, NotePage } from './note-design';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** id を持つものの並びをまとめる（ページの並び・シールの並びの両方に使う） */
function mergeList<T extends { id: string }>(base: T[], mine: T[], theirs: T[], mergeOne: (b: T, m: T, t: T) => T): T[] {
  const baseById = new Map(base.map((x) => [x.id, x]));
  const mineById = new Map(mine.map((x) => [x.id, x]));
  const theirsById = new Map(theirs.map((x) => [x.id, x]));
  const result: T[] = [];

  for (const t of theirs) {
    const b = baseById.get(t.id);
    const m = mineById.get(t.id);
    if (b && !m) {
      // 自分が消したもの：ほかの人が変えていなければ消す、変えていれば残す
      if (same(b, t)) continue;
      result.push(t);
    } else if (b && m) {
      result.push(mergeOne(b, m, t));
    } else if (!b && m) {
      // （まれ）同じ id を両方が作った
      result.push(m);
    } else {
      // ほかの人が足したもの
      result.push(t);
    }
  }

  // 自分が足したもの：自分の並びで直前にあったものの後ろに入れる
  mine.forEach((m, i) => {
    if (baseById.has(m.id) || theirsById.has(m.id)) return;
    const before = mine
      .slice(0, i)
      .reverse()
      .find((x) => result.some((r) => r.id === x.id));
    const at = before ? result.findIndex((r) => r.id === before.id) + 1 : 0;
    result.splice(at, 0, m);
  });

  // 自分が並べ替えたときは、自分の並びを優先する（両方にあるものだけ）
  const baseOrder = base.map((x) => x.id).filter((id) => mineById.has(id) && theirsById.has(id));
  const mineOrder = mine.map((x) => x.id).filter((id) => baseById.has(id) && theirsById.has(id));
  if (!same(baseOrder, mineOrder)) {
    const rank = new Map(mine.map((x, i) => [x.id, i]));
    const keep = result.filter((x) => rank.has(x.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    let k = 0;
    return result.map((x) => (rank.has(x.id) ? keep[k++] : x));
  }
  return result;
}

/** 1 つの値（オブジェクト）のフィールドごとのマージ */
function mergeFields<T extends object>(base: T, mine: T, theirs: T, skip: (keyof T)[] = []): T {
  const out = { ...theirs };
  const keys = new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)]) as Set<keyof T>;
  for (const key of keys) {
    if (skip.includes(key)) continue;
    if (!same(base[key], mine[key])) {
      if (mine[key] === undefined) delete out[key];
      else out[key] = mine[key];
    }
  }
  return out;
}

function mergeItem(b: DecoItem, m: DecoItem, t: DecoItem): DecoItem {
  return mergeFields(b, m, t);
}

function mergePage(b: NotePage, m: NotePage, t: NotePage): NotePage {
  const merged = mergeFields(b, m, t, ['items']);
  return { ...merged, items: mergeList(b.items, m.items, t.items, mergeItem) };
}

export function mergeNotePages(base: NotePage[], mine: NotePage[], theirs: NotePage[]): NotePage[] {
  const merged = mergeList(base, mine, theirs, mergePage);
  return merged.length ? merged : mine;
}
