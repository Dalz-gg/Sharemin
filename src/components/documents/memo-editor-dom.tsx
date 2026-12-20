'use dom';

/**
 * 共有メモの本文エディタ（Web の仕組みで動く「DOM コンポーネント」）
 * スマホでは画面の中の小さなブラウザで動き、Web 版ではそのまま動きます。
 *
 * ・太字や見出し、リスト、チェックリスト、文字の色などの書式
 * ・だれがどの行を書いたかを覚えておき、「ハイライト」で色とお名前を表示
 * ・ほかの人の変更は、書いている最中でなければすぐ取り込む（カーソルの位置はなるべく保つ）
 * ・ほかの人が書いた内容は、表示する前に安全な形に直す（決まったタグ・属性だけ残す）
 */
import { useDOMImperativeHandle, type DOMImperativeFactory } from 'expo/dom';
import { useEffect, useRef, type Ref } from 'react';

import { MEMO_HIGHLIGHT, MEMO_PHOTO_PATH, MemoTextColors, rgbOf, sanitizeMemoHtml } from '@/lib/memo-format';

export type MemoCommand =
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'highlight'
  | 'color'
  | 'bullet'
  | 'dash'
  | 'number'
  | 'check'
  | 'indent'
  | 'outdent'
  | 'quote'
  | 'image';

export type MemoFormatState = {
  block: 'title' | 'heading' | 'subheading' | 'body' | 'quote';
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  list: 'bullet' | 'dash' | 'number' | 'check' | null;
};

export interface MemoEditorRef extends DOMImperativeFactory {
  exec: (...args: Parameters<DOMImperativeFactory[string]>) => void;
  focus: () => void;
  blur: () => void;
}

type Person = { id: string; name: string; color: string };

type Props = {
  ref?: Ref<MemoEditorRef>;
  dom?: import('expo/dom').DOMProps;
  /** 最初に表示する内容 */
  initialHtml: string;
  /** ほかの人の変更（version が変わったら取り込む） */
  remoteHtml: string;
  remoteVersion: number;
  userId: string;
  people: Person[];
  showHighlights: boolean;
  editable: boolean;
  placeholder: string;
  colors: { text: string; muted: string; background: string; primary: string; quote: string; check: string };
  /** 写真の保存場所 → 表示用 URL */
  photoUrls: Record<string, string>;
  /** アプリで選んでいる書体（expo-font の名前。例：ZenKakuGothicNew_400Regular） */
  fonts: { regular: string; bold: string; display: string };
  onChange: (html: string, text: string) => Promise<void>;
  onFocusChange: (focused: boolean) => Promise<void>;
  onFormatState: (state: MemoFormatState) => Promise<void>;
};

// ---------------------------------------------------------------------
// カーソル位置（文字数）を覚えて、中身を入れ替えたあとに戻す
// ---------------------------------------------------------------------
function caretOffset(root: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !root.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.selectNodeContents(root);
  range.setEnd(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
  return range.toString().length;
}

function restoreCaret(root: HTMLElement, offset: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let left = offset;
  let node = walker.nextNode();
  while (node) {
    const len = node.textContent?.length ?? 0;
    if (left <= len) {
      const range = document.createRange();
      range.setStart(node, left);
      range.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      return;
    }
    left -= len;
    node = walker.nextNode();
  }
}

function nowLabel(): string {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** カーソルのある「行」（編集欄の直下の要素か、リストの項目） */
function currentBlock(root: HTMLElement): HTMLElement | null {
  const sel = window.getSelection();
  let node: Node | null = sel?.anchorNode ?? null;
  while (node && node !== root) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.tagName === 'LI' || el.parentElement === root) return el;
    }
    node = node.parentNode;
  }
  return null;
}

const GOOGLE_FAMILIES: Record<string, string> = {
  ZenKakuGothicNew: 'Zen Kaku Gothic New',
  ZenOldMincho: 'Zen Old Mincho',
  ZenMaruGothic: 'Zen Maru Gothic',
  KleeOne: 'Klee One',
  IBMPlexMono: 'IBM Plex Mono',
};

/** 'ZenOldMincho_900Black' → { family: 'Zen Old Mincho', weight: 900 } */
function googleFont(name: string): { family: string; weight: number } {
  const [base, style = ''] = name.split('_');
  const family = GOOGLE_FAMILIES[base] ?? base.replace(/([a-z])([A-Z])/g, '$1 $2');
  const weight = Number(style.match(/^\d+/)?.[0] ?? 400);
  return { family, weight };
}

/**
 * 書体の CSS
 * Web 版ではアプリが読み込んだ書体（expo-font の名前）をそのまま使い、
 * スマホの中のブラウザでは Google Fonts から同じ書体を読み込む
 */
function fontCss(fonts: Props['fonts']): { link: string | null; body: string; heading: string; bold: string } {
  const inApp =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView);
  if (!inApp) {
    return {
      link: null,
      body: `font-family: '${fonts.regular}', sans-serif; font-weight: normal;`,
      heading: `font-family: '${fonts.display}', serif; font-weight: normal;`,
      bold: `font-family: '${fonts.bold}', sans-serif; font-weight: normal;`,
    };
  }
  const r = googleFont(fonts.regular);
  const b = googleFont(fonts.bold);
  const d = googleFont(fonts.display);
  const byFamily = new Map<string, Set<number>>();
  for (const f of [r, b, d]) byFamily.set(f.family, (byFamily.get(f.family) ?? new Set()).add(f.weight));
  const query = [...byFamily.entries()]
    .map(
      ([family, weights]) => `family=${family.replace(/ /g, '+')}:wght@${[...weights].sort((x, y) => x - y).join(';')}`,
    )
    .join('&');
  return {
    link: `https://fonts.googleapis.com/css2?${query}&display=swap`,
    body: `font-family: '${r.family}', sans-serif; font-weight: ${r.weight};`,
    heading: `font-family: '${d.family}', serif; font-weight: ${d.weight};`,
    bold: `font-family: '${b.family}', sans-serif; font-weight: ${b.weight};`,
  };
}

export default function MemoEditor({
  ref,
  initialHtml,
  remoteHtml,
  remoteVersion,
  userId,
  people,
  showHighlights,
  editable,
  placeholder,
  colors,
  fonts,
  photoUrls,
  onChange,
  onFocusChange,
  onFormatState,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const lastTyped = useRef(0);
  const pendingRemote = useRef<string | null>(null);
  // 書式のボタンを押すと編集欄からフォーカスが外れるので、選んでいた範囲を覚えておく
  const savedRange = useRef<Range | null>(null);
  const changeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ initialHtml, userId, colors, onChange, onFormatState, photoUrls });
  useEffect(() => {
    latest.current = { initialHtml, userId, colors, onChange, onFormatState, photoUrls };
  });

  function emitChange() {
    if (changeTimer.current) clearTimeout(changeTimer.current);
    changeTimer.current = setTimeout(() => {
      const root = box.current;
      if (!root) return;
      // 写真の表示用 URL（期限つき）は保存しない
      const copy = root.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('img').forEach((img) => img.removeAttribute('src'));
      const photos = copy.querySelectorAll('img').length;
      const text = root.innerText.replace(/\n{3,}/g, '\n\n').trim();
      latest.current.onChange(copy.innerHTML, text || (photos ? '［写真］' : ''));
    }, 450);
  }

  function emitFormat() {
    const root = box.current;
    if (!root) return;
    const block = currentBlock(root);
    const tag = block?.tagName;
    const quote = block?.closest('blockquote');
    const list = block?.tagName === 'LI' ? block.parentElement : null;
    latest.current.onFormatState({
      block: quote ? 'quote' : tag === 'H1' ? 'title' : tag === 'H2' ? 'heading' : tag === 'H3' ? 'subheading' : 'body',
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strike: document.queryCommandState('strikeThrough'),
      list: list
        ? list.tagName === 'OL'
          ? 'number'
          : list.className === 'dash'
            ? 'dash'
            : list.className === 'check'
              ? 'check'
              : 'bullet'
        : null,
    });
  }

  /** 書いた行に「だれが・いつ」を付ける */
  function markAuthor() {
    const root = box.current;
    if (!root) return;
    const block = currentBlock(root);
    if (!block) return;
    block.setAttribute('data-by', latest.current.userId);
    block.setAttribute('data-at', nowLabel());
  }

  function fillPhotos() {
    const root = box.current;
    if (!root) return;
    const urls = latest.current.photoUrls;
    root.querySelectorAll('img[data-path]').forEach((img) => {
      const url = urls[img.getAttribute('data-path') ?? ''];
      if (url && img.getAttribute('src') !== url) img.setAttribute('src', url);
    });
  }

  function applyRemote(html: string) {
    const root = box.current;
    if (!root) return;
    const clean = sanitizeMemoHtml(html);
    if (clean === root.innerHTML) return;
    const focused = document.activeElement === root;
    const offset = focused ? caretOffset(root) : null;
    root.innerHTML = clean;
    fillPhotos();
    if (offset !== null) restoreCaret(root, offset);
  }

  // 選んでいる範囲を覚える
  useEffect(() => {
    const onSelection = () => {
      const root = box.current;
      const sel = window.getSelection();
      if (root && sel && sel.rangeCount > 0 && root.contains(sel.anchorNode))
        savedRange.current = sel.getRangeAt(0).cloneRange();
    };
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, []);

  // 最初の内容
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    root.innerHTML = sanitizeMemoHtml(latest.current.initialHtml) || '<h1><br></h1>';
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('defaultParagraphSeparator', false, 'div');
  }, []);

  const applyRemoteRef = useRef(applyRemote);
  useEffect(() => {
    applyRemoteRef.current = applyRemote;
  });

  // ほかの人の変更：書いている最中（1.2 秒以内に入力）なら、少し待ってから取り込む
  useEffect(() => {
    if (!remoteVersion) return;
    pendingRemote.current = remoteHtml;
    const tryApply = () => {
      if (pendingRemote.current === null) return;
      if (Date.now() - lastTyped.current < 1200) {
        setTimeout(tryApply, 600);
        return;
      }
      applyRemoteRef.current(pendingRemote.current);
      pendingRemote.current = null;
    };
    tryApply();
  }, [remoteVersion, remoteHtml]);

  // 写真に表示用の URL を付ける（届いたものから順に）
  useEffect(() => fillPhotos());

  useDOMImperativeHandle(
    ref as Ref<MemoEditorRef>,
    () => ({
      focus: () => {
        const root = box.current;
        if (!root) return;
        root.focus();
        const range = savedRange.current;
        if (range && root.contains(range.startContainer)) {
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
      },
      blur: () => box.current?.blur(),
      exec: (...args: Parameters<DOMImperativeFactory[string]>) => {
        const command = String(args[0]);
        const value = typeof args[1] === 'string' ? args[1] : undefined;
        const root = box.current;
        if (!root) return;
        if (document.activeElement !== root) {
          root.focus();
          const range = savedRange.current;
          if (range && root.contains(range.startContainer)) {
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
          }
        }
        if (command === 'focus') return;
        const block = () => currentBlock(root);
        switch (command as MemoCommand) {
          case 'title':
            document.execCommand('formatBlock', false, 'h1');
            break;
          case 'heading':
            document.execCommand('formatBlock', false, 'h2');
            break;
          case 'subheading':
            document.execCommand('formatBlock', false, 'h3');
            break;
          case 'body':
            document.execCommand('formatBlock', false, 'div');
            break;
          case 'image': {
            // 写真を、カーソルのある行の下に入れる
            if (!value || !MEMO_PHOTO_PATH.test(value)) break;
            const url = latest.current.photoUrls[value];
            const src = url ? ` src="${url.replace(/"/g, '&quot;')}"` : '';
            document.execCommand(
              'insertHTML',
              false,
              `<div class="photo"><img data-path="${value}" alt="写真"${src}></div><div><br></div>`,
            );
            break;
          }
          case 'quote': {
            const inQuote = block()?.closest('blockquote');
            document.execCommand('formatBlock', false, inQuote ? 'div' : 'blockquote');
            break;
          }
          case 'bold':
            document.execCommand('bold');
            break;
          case 'italic':
            document.execCommand('italic');
            break;
          case 'underline':
            document.execCommand('underline');
            break;
          case 'strike':
            document.execCommand('strikeThrough');
            break;
          case 'highlight': {
            const current = document.queryCommandValue('backColor').replace(/\s/g, '');
            const on = current === rgbOf(MEMO_HIGHLIGHT).replace(/\s/g, '');
            document.execCommand('hiliteColor', false, on ? 'transparent' : MEMO_HIGHLIGHT);
            break;
          }
          case 'color':
            document.execCommand(
              'foreColor',
              false,
              value && (MemoTextColors as readonly string[]).includes(value) ? value : latest.current.colors.text,
            );
            break;
          case 'bullet':
          case 'dash':
          case 'check':
          case 'number': {
            const li = block();
            const list = li?.tagName === 'LI' ? li.parentElement : null;
            const kind = list ? (list.tagName === 'OL' ? 'number' : list.className || 'bullet') : null;
            if (kind === command) {
              // 同じリストをもう一度押したら、リストをやめる
              document.execCommand(command === 'number' ? 'insertOrderedList' : 'insertUnorderedList');
              break;
            }
            if (list && (command === 'number') !== (list.tagName === 'OL')) {
              document.execCommand(list.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList');
            }
            if (!list || (command === 'number') !== (list.tagName === 'OL')) {
              document.execCommand(command === 'number' ? 'insertOrderedList' : 'insertUnorderedList');
            }
            const now = block();
            const ul = now?.tagName === 'LI' ? now.parentElement : null;
            if (ul && ul.tagName === 'UL') ul.className = command === 'bullet' ? '' : command;
            if (ul && !ul.className) ul.removeAttribute('class');
            break;
          }
          case 'indent':
          case 'outdent': {
            const b = block();
            if (b?.tagName === 'LI') {
              document.execCommand(command);
            } else if (b) {
              const level = Number(b.getAttribute('data-indent') ?? 0) + (command === 'indent' ? 1 : -1);
              if (level <= 0) b.removeAttribute('data-indent');
              else b.setAttribute('data-indent', String(Math.min(4, level)));
            }
            break;
          }
        }
        markAuthor();
        emitChange();
        emitFormat();
      },
    }),
    [],
  );

  const c = colors;
  const f = fontCss(fonts);
  const highlightCss = showHighlights
    ? people
        .filter((p) => p.id !== userId)
        .map(
          (p) =>
            `.memo.hl [data-by="${p.id}"]{box-shadow:inset 3px 0 0 ${p.color};background:${p.color}14}` +
            `.memo.hl [data-by="${p.id}"]::after{content:"${p.name.replace(/["\\<>\n{}]/g, '')}  " attr(data-at);color:${p.color}}`,
        )
        .join('\n')
    : '';

  return (
    <div style={{ minHeight: '100%', background: c.background }}>
      {f.link && <link rel="stylesheet" href={f.link} />}
      <style>{`
        html, body { margin: 0; background: ${c.background}; -webkit-text-size-adjust: 100%; }
        .memo { outline: none; min-height: 70vh; padding: 14px 20px 160px; color: ${c.text};
          ${f.body} font-size: 17px; line-height: 1.7;
          caret-color: ${c.primary}; word-break: break-word; -webkit-user-select: text; user-select: text; }
        .memo:empty::before { content: attr(data-placeholder); color: ${c.muted}; }
        .memo h1 { ${f.heading} font-size: 28px; line-height: 1.3; margin: 6px 0 10px; padding-bottom: 6px; border-bottom: 1px solid ${c.quote}; }
        .memo h2 { ${f.heading} font-size: 22px; line-height: 1.35; margin: 10px 0 4px; }
        .memo h3 { ${f.bold} font-size: 18px; line-height: 1.4; margin: 8px 0 2px; }
        .memo b, .memo strong { ${f.bold} }
        .memo div, .memo p { margin: 0; }
        .memo ul, .memo ol { margin: 0; padding-left: 26px; }
        .memo ul.dash { list-style: none; }
        .memo ul.dash > li::before { content: '–'; display: inline-block; width: 18px; margin-left: -18px; }
        .memo ul.check { list-style: none; padding-left: 30px; }
        .memo ul.check > li { position: relative; }
        .memo ul.check > li::before { content: ''; position: absolute; left: -28px; top: 4px; width: 18px; height: 18px;
          border-radius: 50%; border: 1.5px solid ${c.muted}; box-sizing: border-box; }
        .memo ul.check > li[data-checked="true"] { color: ${c.muted}; }
        .memo ul.check > li[data-checked="true"]::before { background: ${c.check}; border-color: ${c.check};
          box-shadow: inset 0 0 0 3px ${c.background}; }
        .memo img { display: block; max-width: 100%; height: auto; min-height: 60px; border-radius: 10px; margin: 8px 0;
          background: ${c.quote}; }
        .memo blockquote { margin: 4px 0; padding: 2px 0 2px 14px; border-left: 3px solid ${c.quote}; color: ${c.text}; }
        .memo [data-indent="1"] { margin-left: 24px; } .memo [data-indent="2"] { margin-left: 48px; }
        .memo [data-indent="3"] { margin-left: 72px; } .memo [data-indent="4"] { margin-left: 96px; }
        .memo.hl { padding-left: 96px; }
        .memo.hl [data-by] { position: relative; border-radius: 4px; }
        .memo.hl [data-by]::after { position: absolute; left: -92px; top: 2px; width: 84px; font-size: 10px; line-height: 1.3;
          font-weight: 600; white-space: pre-wrap; text-align: right; }
        .memo.hl li[data-by]::after { left: -122px; }
        ${highlightCss}
      `}</style>
      <div
        ref={box}
        className={`memo${showHighlights ? ' hl' : ''}`}
        contentEditable={editable}
        suppressContentEditableWarning
        data-placeholder={placeholder}
        spellCheck={false}
        onInput={() => {
          lastTyped.current = Date.now();
          markAuthor();
          emitChange();
          emitFormat();
        }}
        onKeyUp={emitFormat}
        onMouseUp={emitFormat}
        onFocus={() => {
          onFocusChange(true);
          emitFormat();
        }}
        onBlur={() => onFocusChange(false)}
        onPaste={(e) => {
          // 貼り付けは文字だけにする（ほかのアプリの書式やスクリプトを入れない）
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain');
          document.execCommand('insertText', false, text);
        }}
        onClick={(e) => {
          // チェックリストの丸を押したら、チェックを付け外し
          const target = e.target as HTMLElement;
          const li = target.closest('ul.check > li') as HTMLElement | null;
          if (!li) return;
          const rect = li.getBoundingClientRect();
          if (e.clientX < rect.left + 4) {
            if (li.getAttribute('data-checked') === 'true') li.removeAttribute('data-checked');
            else li.setAttribute('data-checked', 'true');
            markAuthor();
            emitChange();
          }
        }}
      />
    </div>
  );
}
