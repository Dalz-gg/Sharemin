/**
 * 共有メモの書式で使う決まりごと
 *   ・保存できる文字の色とマーカーの色
 *   ・ほかの人が書いた HTML を、表示する前に安全な形に直す（決まったタグ・属性だけ残す）
 */
/** 文字の色（この色だけを保存できる） */
export const MemoTextColors = ['#E05A5A', '#E8913A', '#3E9E6A', '#3E7BD6', '#8C6BC8'] as const;
/** マーカーの色 */
export const MEMO_HIGHLIGHT = '#FBE27A';

// ---------------------------------------------------------------------
// 安全な HTML に直す
// ---------------------------------------------------------------------
const KEEP = new Set([
  'DIV',
  'P',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'SPAN',
  'H1',
  'H2',
  'H3',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
]);
const DROP = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'IMG',
  'VIDEO',
  'AUDIO',
  'SVG',
  'MATH',
  'LINK',
  'META',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'BUTTON',
  'FORM',
]);
const UUID = /^[0-9a-f-]{36}$/;

export function rgbOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}
const ALLOWED_COLORS = new Set([...MemoTextColors.map(rgbOf), ...MemoTextColors.map((c) => c.toLowerCase())]);
const ALLOWED_BACKGROUNDS = new Set([rgbOf(MEMO_HIGHLIGHT), MEMO_HIGHLIGHT.toLowerCase()]);

function cleanNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return doc.createTextNode(node.textContent ?? '');
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as HTMLElement;
  if (DROP.has(el.tagName)) return null;
  const children = Array.from(el.childNodes)
    .map((child) => cleanNode(child, doc))
    .filter((child): child is Node => child !== null);
  let tag = el.tagName;
  if (tag === 'FONT') tag = 'SPAN';
  if (!KEEP.has(tag)) {
    // 知らないタグは中身だけ残す
    const fragment = doc.createDocumentFragment();
    children.forEach((child) => fragment.appendChild(child));
    return fragment;
  }
  const out = doc.createElement(tag);
  if (tag === 'UL' && (el.className === 'dash' || el.className === 'check')) out.className = el.className;
  if (tag === 'LI' && el.getAttribute('data-checked') === 'true') out.setAttribute('data-checked', 'true');
  const by = el.getAttribute('data-by');
  if (by && UUID.test(by)) out.setAttribute('data-by', by);
  const at = el.getAttribute('data-at');
  if (at && /^[0-9/ :]{1,20}$/.test(at)) out.setAttribute('data-at', at);
  const indent = el.getAttribute('data-indent');
  if (indent && /^[1-4]$/.test(indent)) out.setAttribute('data-indent', indent);
  if (tag === 'SPAN') {
    const color = (el.style.color || el.getAttribute('color') || '').toLowerCase();
    const background = (el.style.backgroundColor || '').toLowerCase();
    if (ALLOWED_COLORS.has(color)) out.style.color = color;
    if (ALLOWED_BACKGROUNDS.has(background)) out.style.backgroundColor = background;
    if (el.style.fontWeight === 'bold' || el.style.fontWeight === '700') out.style.fontWeight = 'bold';
    if (el.style.fontStyle === 'italic') out.style.fontStyle = 'italic';
    const deco = el.style.textDecorationLine || el.style.textDecoration || '';
    if (deco.includes('underline') || deco.includes('line-through')) {
      out.style.textDecoration = ['underline', 'line-through'].filter((d) => deco.includes(d)).join(' ');
    }
  }
  children.forEach((child) => out.appendChild(child));
  return out;
}

export function sanitizeMemoHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return '';
  const parsed = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const box = document.createElement('div');
  Array.from(parsed.body.childNodes).forEach((child) => {
    const cleaned = cleanNode(child, document);
    if (cleaned) box.appendChild(cleaned);
  });
  return box.innerHTML;
}
