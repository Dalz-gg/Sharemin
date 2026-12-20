-- =====================================================================
-- Sharemin：やりたいことの「やりたい度」とコメント
--
-- ・やりたい度（wish_ratings）：メンバー各自が、やりたいこと1件ごとに
--   1〜5 で評価します。1人1件につき1評価で、変更・取り消しができます。
--   一覧では平均と人数を見せて、優先順位が分かるようにします。
-- ・コメント（wish_comments）：やりたいことの詳細で、メンバーがコメントできます。
--
-- 使い方：0001〜0013 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- やりたい度（5段階評価）
-- ---------------------------------------------------------------------
create table public.wish_ratings (
  wish_id    uuid not null references public.wishes (id) on delete cascade,
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- やりたい度：1（いつかでいい）〜 5（いちばんやりたい）
  rating     smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (wish_id, user_id)
);

create index wish_ratings_space_idx on public.wish_ratings (space_id);

create trigger wish_ratings_set_updated_at
  before update on public.wish_ratings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- やりたいことへのコメント
-- ---------------------------------------------------------------------
create table public.wish_comments (
  id         uuid primary key default gen_random_uuid(),
  wish_id    uuid not null references public.wishes (id) on delete cascade,
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index wish_comments_wish_idx on public.wish_comments (wish_id, created_at);
create index wish_comments_space_idx on public.wish_comments (space_id);

-- ---------------------------------------------------------------------
-- 共通のしかけ
-- ---------------------------------------------------------------------
-- このやりたいことを見てよいか（スペースのメンバーかどうか）
create or replace function public.can_see_wish(p_wish_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.wishes w
     where w.id = p_wish_id
       and public.is_space_member(w.space_id)
  );
$$;

revoke execute on function public.can_see_wish(uuid) from public, anon;
grant execute on function public.can_see_wish(uuid) to authenticated;

-- space_id は、やりたいことと同じものにそろえる（ちがう値を入れられないように）
-- 評価の変更では、対象と評価した人を変えられないようにする
create or replace function public.wish_children_fill_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.wish_id    := old.wish_id;
    new.user_id    := old.user_id;
    new.created_at := old.created_at;
  end if;
  select w.space_id into new.space_id from public.wishes w where w.id = new.wish_id;
  return new;
end;
$$;

create trigger wish_ratings_fill_space
  before insert or update on public.wish_ratings
  for each row execute function public.wish_children_fill_space();

create trigger wish_comments_fill_space
  before insert on public.wish_comments
  for each row execute function public.wish_children_fill_space();

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）
-- ---------------------------------------------------------------------
alter table public.wish_ratings  enable row level security;
alter table public.wish_comments enable row level security;

create policy "wish_ratings: メンバーが読める"
  on public.wish_ratings for select to authenticated
  using (public.can_see_wish(wish_id));

create policy "wish_ratings: 自分の評価を付けられる"
  on public.wish_ratings for insert to authenticated
  with check (user_id = auth.uid() and public.can_see_wish(wish_id));

create policy "wish_ratings: 自分の評価を変えられる"
  on public.wish_ratings for update to authenticated
  using (user_id = auth.uid() and public.can_see_wish(wish_id))
  with check (user_id = auth.uid() and public.can_see_wish(wish_id));

create policy "wish_ratings: 自分の評価を取り消せる"
  on public.wish_ratings for delete to authenticated
  using (user_id = auth.uid());

create policy "wish_comments: メンバーが読める"
  on public.wish_comments for select to authenticated
  using (public.can_see_wish(wish_id));

create policy "wish_comments: メンバーが書ける"
  on public.wish_comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_see_wish(wish_id));

-- 消せるのは、書いた本人かスペースの owner
create policy "wish_comments: 本人か owner が消せる"
  on public.wish_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_space_owner(space_id));

grant select, insert, update, delete on public.wish_ratings  to authenticated;
grant select, insert, delete         on public.wish_comments to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム配信（評価・コメント）
-- ---------------------------------------------------------------------
alter table public.wish_ratings  replica identity full;
alter table public.wish_comments replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.wish_ratings, public.wish_comments;
  end if;
end;
$$;
