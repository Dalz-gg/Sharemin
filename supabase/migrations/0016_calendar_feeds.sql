-- =====================================================================
-- Sharemin：照会カレンダー（iCloud などの「公開カレンダー」のリンク）
--
-- ・iPhone のカレンダーの「公開カレンダー」や Google カレンダーの
--   「iCal 形式の非公開 URL」など、.ics のリンクを登録できるようにします。
-- ・リンクを知っている人は予定を見られてしまうので、登録した本人だけが
--   読み書きできます（スペースの友達にも見えません）。
-- ・予定の中身は保存しません。カレンダーを開いたときに、
--   Edge Function「calendar-feed」を通してそのつど読み込みます。
--
-- 使い方：0001〜0015 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

create table if not exists public.calendar_feeds (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(trim(name)) between 1 and 40),
  -- https:// か webcal:// で始まるリンク
  url        text not null check (url ~* '^(https|webcal)://' and char_length(url) <= 2000),
  -- 表示の色（SpaceTones の key。null はテーマの色）
  color      text check (color is null or char_length(color) <= 20),
  -- カレンダーに出すか
  visible    boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists calendar_feeds_user_idx on public.calendar_feeds (user_id, created_at);

alter table public.calendar_feeds enable row level security;

drop policy if exists "calendar_feeds: 本人だけが読める" on public.calendar_feeds;
create policy "calendar_feeds: 本人だけが読める"
  on public.calendar_feeds for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "calendar_feeds: 本人だけが追加できる" on public.calendar_feeds;
create policy "calendar_feeds: 本人だけが追加できる"
  on public.calendar_feeds for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "calendar_feeds: 本人だけが変更できる" on public.calendar_feeds;
create policy "calendar_feeds: 本人だけが変更できる"
  on public.calendar_feeds for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "calendar_feeds: 本人だけが消せる" on public.calendar_feeds;
create policy "calendar_feeds: 本人だけが消せる"
  on public.calendar_feeds for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.calendar_feeds to authenticated;
