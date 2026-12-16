-- =====================================================================
-- Sharemin：ノートのデコレーション・メモのホワイトボード・みんなの気分
--
-- 使い方：0001〜0006 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
--
-- このファイルでできること
--   1. ノート：ページ・写真・背景・シールなどのデザインを保存できる（documents.content）
--   2. メモ：スペースで 1 枚のホワイトボード。付箋の位置・色を保存し、
--      みんなで書き換えられる。手書きの線（board_strokes）も保存できる
--   3. 日記：本文が「自分だけ」でも、気分だけはメンバーに見せられる（documents.share_mood）
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. documents に列を足す
--   content    … ノートのページ（写真・背景・飾り）や、付箋の位置・色（JSON）
--   share_mood … 日記の気分をメンバーに見せるか
-- ---------------------------------------------------------------------
alter table public.documents
  add column content jsonb not null default '{}'::jsonb,
  -- いままでの日記は「見せない」にしておき、これから書く日記は「見せる」を初期値にする
  add column share_mood boolean not null default false;

alter table public.documents alter column share_mood set default true;

alter table public.documents
  add constraint documents_content_is_object check (jsonb_typeof(content) = 'object'),
  -- 大きすぎるデザインは保存しない（写真そのものは Storage に置くので、ここは設定だけ）
  add constraint documents_content_size check (pg_column_size(content) <= 400000);

-- ---------------------------------------------------------------------
-- 2. メモ（ホワイトボードの付箋）は、メンバー全員が書き換えられる
--   ・「メンバー全員」に公開された付箋だけ。「自分だけ」の付箋は今までどおり本人だけ
--   ・ほかの人が「自分だけ」に変えることはできない（with check で公開のままに限る）
--   ・削除は今までどおり、書いた人か owner
-- ---------------------------------------------------------------------
create policy "documents: 共有メモは全員が編集できる"
  on public.documents for update to authenticated
  using (kind = 'memo' and visibility = 'space' and public.is_space_member(space_id))
  with check (kind = 'memo' and visibility = 'space' and public.is_space_member(space_id));

-- ---------------------------------------------------------------------
-- 3. ホワイトボードの手書きの線
--   points … [x1, y1, x2, y2, ...]（ボードの幅を 1 としたときの位置）
-- ---------------------------------------------------------------------
create table public.board_strokes (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  points     jsonb not null check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) between 2 and 4000),
  color      text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  width      real not null default 0.008 check (width > 0 and width <= 0.1),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index board_strokes_space_idx on public.board_strokes (space_id, created_at);

alter table public.board_strokes enable row level security;

create policy "board_strokes: メンバーが読める"
  on public.board_strokes for select to authenticated
  using (public.is_space_member(space_id));

create policy "board_strokes: メンバーが自分の名前で書ける"
  on public.board_strokes for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = auth.uid());

-- ホワイトボードなので、消すのはメンバーならだれでもできる
create policy "board_strokes: メンバーが消せる"
  on public.board_strokes for delete to authenticated
  using (public.is_space_member(space_id));

grant select, insert, delete on public.board_strokes to authenticated;

-- ---------------------------------------------------------------------
-- 4. みんなの気分：スペースのメンバーの日記の「気分」だけを返す
--   本文が「自分だけ」でも、share_mood が true なら気分は見せる
-- ---------------------------------------------------------------------
create or replace function public.space_moods(p_space_id uuid, p_from date, p_to date)
returns table (user_id uuid, diary_date date, mood text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.created_by, d.diary_date, d.mood
  from public.documents d
  where public.is_space_member(p_space_id)
    and d.space_id = p_space_id
    and d.kind = 'diary'
    and d.mood is not null
    and d.diary_date between p_from and p_to
    and p_to - p_from <= 62
    and (d.visibility = 'space' or d.share_mood or d.created_by = auth.uid())
  order by d.diary_date;
$$;

revoke execute on function public.space_moods(uuid, date, date) from public, anon;
grant execute on function public.space_moods(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 5. ノートに貼る写真ファイル（Storage の photos の中の「スペースID/notes/」）
--   見る・消すルールは 0006 のものがそのまま使われます（メンバーが見られる、上げた本人が消せる）
-- ---------------------------------------------------------------------
create policy "ノート写真：メンバーが追加できる"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos'
    and name ~ '^[0-9a-f-]{36}/notes/[0-9a-f-]{36}(_thumb)?\.jpg$'
    and public.is_space_member(public.photo_file_space(name))
  );

-- ---------------------------------------------------------------------
-- 6. リアルタイム配信（手書きの線）
--   消したときにどの線かが分かるよう、replica identity を full にする
-- ---------------------------------------------------------------------
alter table public.board_strokes replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.board_strokes;
  end if;
end;
$$;
