// =====================================================================
// Sharemin：照会カレンダーを読み込む Edge Function「calendar-feed」
//
// アプリ（とくに Web 版）からは、ブラウザの決まりで iCloud などの .ics を
// 直接読めないため、この関数が代わりに読みに行き、中身をそのまま返します。
//
// ・ログインしている本人が登録したリンク（calendar_feeds）だけを読みます。
//   データベースの決まり（RLS）で、他人のリンクは見えません。
// ・読みに行けるのは https の外部のサイトだけです（webcal:// は https:// に読みかえ）。
//
// 置き方：Supabase のダッシュボード →「Edge Functions」→「Deploy a new function」
// →「Via Editor」で、名前を calendar-feed にして、このファイルの中身を貼り付けます。
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** 読み込む大きさの上限（5MB） */
const MAX_BYTES = 5 * 1024 * 1024;

function reply(status: number, body: string, type = 'application/json; charset=utf-8') {
  return new Response(body, { status, headers: { ...cors, 'Content-Type': type } });
}

function fail(status: number, message: string) {
  return reply(status, JSON.stringify({ error: message }));
}

/** 外部の https のサイトか（パソコンの中や社内のサーバーには行かない） */
function isSafeUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.replace(/^webcal:\/\//i, 'https://'));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  const host = url.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost')) return null;
  if (/\.(local|internal|lan|home|corp)$/.test(host)) return null;
  // IP アドレスで直接書いたものは使わない
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[')) return null;
  return url;
}

async function readFeed(start: URL): Promise<string> {
  let url = start;
  // 転送（リダイレクト）は 3 回まで。転送先も同じように確かめる
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, {
      redirect: 'manual',
      headers: { Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.1', 'User-Agent': 'Sharemin-Calendar/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      const safe = next ? isSafeUrl(new URL(next, url).toString()) : null;
      if (!safe) throw new Error('転送先のリンクを読めませんでした。');
      url = safe;
      continue;
    }
    if (!res.ok) throw new Error(`カレンダーを読めませんでした（${res.status}）。リンクが正しいか確かめてください。`);
    const length = Number(res.headers.get('content-length') ?? 0);
    if (length > MAX_BYTES) throw new Error('カレンダーが大きすぎて読み込めません。');
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('カレンダーが大きすぎて読み込めません。');
    if (!text.includes('BEGIN:VCALENDAR')) throw new Error('カレンダーの形式（.ics）ではありませんでした。');
    return text;
  }
  throw new Error('転送が多すぎて読めませんでした。');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    return await handle(req);
  } catch (e) {
    // 思わぬエラーでも、アプリに理由が届くように返す
    return fail(500, `カレンダーを読み込む途中でエラーが起きました：${e instanceof Error ? e.message : String(e)}`);
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'POST') return fail(405, 'POST で呼んでください。');

  const authorization = req.headers.get('Authorization') ?? '';
  // 公開してよい鍵（anon / publishable）。環境変数になければ、アプリが送ってきた apikey を使う
  const key = Deno.env.get('SUPABASE_ANON_KEY') || req.headers.get('apikey') || '';
  if (!key) return fail(500, 'Supabase の鍵が見つかりませんでした。');
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });

  // ログインしている人か確かめる
  const token = authorization.replace(/^Bearer\s+/i, '');
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return fail(401, 'ログインし直してください。');

  let feedId = '';
  try {
    feedId = String((await req.json())?.feedId ?? '');
  } catch {
    return fail(400, 'feedId がありません。');
  }
  if (!/^[0-9a-f-]{36}$/i.test(feedId)) return fail(400, 'feedId が正しくありません。');

  // 本人のリンクだけが見える（RLS）
  const { data: feed, error } = await supabase.from('calendar_feeds').select('url').eq('id', feedId).maybeSingle();
  if (error) return fail(500, 'カレンダーの設定を読めませんでした。');
  if (!feed) return fail(404, 'カレンダーが見つかりません。');

  const url = isSafeUrl(feed.url);
  if (!url) return fail(400, 'このリンクは読み込めません（https か webcal のリンクにしてください）。');

  try {
    return reply(200, await readFeed(url), 'text/plain; charset=utf-8');
  } catch (e) {
    return fail(502, e instanceof Error ? e.message : 'カレンダーを読めませんでした。');
  }
}
