-- =====================================================================
-- Sharemin フェーズ2：リスト（やりたいこと・TODO・欲しいもの）
--
-- 使い方：0001_foundation.sql を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- スペースのアイコンを絵文字から「アイコン名」に、色を新しい色合いに変える
-- ---------------------------------------------------------------------
update public.spaces set icon = case icon
    when '🏠' then 'home'
    when '🌸' then 'flower'
    when '✈️' then 'airplane'
    when '🎮' then 'game'
    when '🍰' then 'cafe'
    when '🎵' then 'music'
    when '📚' then 'book'
    when '⚽' then 'ball'
    when '🐶' then 'paw'
    when '⭐' then 'star'
    else icon
  end;

update public.spaces set color = case upper(color)
    when '#FF7A59' then '#C08A55'
    when '#F5B83D' then '#C08A55'
    when '#4CBF8A' then '#3F9E94'
    when '#3FA7D6' then '#5B7FD6'
    when '#7C6CF2' then '#8A78D2'
    when '#E85D9A' then '#C26A86'
    else color
  end;

alter table public.spaces alter column icon  set default 'home';
alter table public.spaces alter column color set default '#5B7FD6';

-- ---------------------------------------------------------------------
-- lists：リストそのもの（例：「京都で行きたい所」）
-- ---------------------------------------------------------------------
create type public.list_kind as enum ('wish', 'todo', 'want');
create type public.visibility as enum ('space', 'private');

create table public.lists (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  kind       public.list_kind not null,
  title      text not null check (char_length(trim(title)) between 1 and 40),
  visibility public.visibility not null default 'space',
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index lists_space_kind_idx on public.lists (space_id, kind);

create trigger lists_set_updated_at
  before update on public.lists
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- list_items：リストの 1 行
-- ---------------------------------------------------------------------
create table public.list_items (
  id          uuid primary key default gen_random_uuid(),
  list_id     uuid not null references public.lists (id) on delete cascade,
  -- どのスペースのものか（権限の判定と、リアルタイム更新の絞り込みに使う。自動で入る）
  space_id    uuid not null references public.spaces (id) on delete cascade,
  title       text not null check (char_length(trim(title)) between 1 and 100),
  note        text not null default '' check (char_length(note) <= 1000),
  url         text not null default '' check (char_length(url) <= 500),
  place_name  text not null default '' check (char_length(place_name) <= 100),
  price       integer check (price is null or price >= 0),
  due_date    date,
  assignee_id uuid references public.profiles (id) on delete set null,
  done        boolean not null default false,
  done_at     timestamptz,
  done_by     uuid references public.profiles (id) on delete set null,
  created_by  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index list_items_list_id_idx on public.list_items (list_id);
create index list_items_space_id_idx on public.list_items (space_id);

create trigger list_items_set_updated_at
  before update on public.list_items
  for each row execute function public.set_updated_at();

-- space_id の自動入力、完了日時の記録、担当者のチェック
create or replace function public.list_items_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select l.space_id into new.space_id from public.lists l where l.id = new.list_id;

  if tg_op = 'INSERT' or new.done is distinct from old.done then
    if new.done then
      new.done_at := now();
      new.done_by := auth.uid();
    else
      new.done_at := null;
      new.done_by := null;
    end if;
  end if;

  if new.assignee_id is not null and not exists (
    select 1 from public.space_members m
     where m.space_id = new.space_id and m.user_id = new.assignee_id
  ) then
    raise exception 'assignee_not_member';
  end if;

  return new;
end;
$$;

create trigger list_items_before_write
  before insert or update on public.list_items
  for each row execute function public.list_items_before_write();

-- ---------------------------------------------------------------------
-- 判定用の関数：このリストを見てよいか
-- （スペースのメンバーで、かつ「全員に公開」か自分が作ったリスト）
-- ---------------------------------------------------------------------
create or replace function public.can_access_list(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lists l
     where l.id = p_list_id
       and public.is_space_member(l.space_id)
       and (l.visibility = 'space' or l.created_by = auth.uid())
  );
$$;

-- このリストの作成者か
create or replace function public.is_list_creator(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lists l where l.id = p_list_id and l.created_by = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）
-- ---------------------------------------------------------------------
alter table public.lists      enable row level security;
alter table public.list_items enable row level security;

-- lists：見られるのは、メンバーかつ（全員に公開 or 自分のリスト）
create policy "lists: 見てよいリストを読める"
  on public.lists for select to authenticated
  using (public.is_space_member(space_id) and (visibility = 'space' or created_by = auth.uid()));

create policy "lists: メンバーが作れる"
  on public.lists for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = auth.uid());

-- 変更・削除は、作った人か、スペースの owner（ただし見えているリストだけ）
create policy "lists: 作った人か owner が変更できる"
  on public.lists for update to authenticated
  using (
    public.can_access_list(id)
    and (created_by = auth.uid() or public.is_space_owner(space_id))
  )
  with check (public.is_space_member(space_id));

create policy "lists: 作った人か owner が削除できる"
  on public.lists for delete to authenticated
  using (
    public.can_access_list(id)
    and (created_by = auth.uid() or public.is_space_owner(space_id))
  );

-- list_items：見えるリストの行は、メンバー全員が読める・追加できる・チェックや編集ができる
create policy "list_items: 見えるリストの行を読める"
  on public.list_items for select to authenticated
  using (public.can_access_list(list_id));

create policy "list_items: 見えるリストに追加できる"
  on public.list_items for insert to authenticated
  with check (public.can_access_list(list_id) and created_by = auth.uid());

create policy "list_items: 見えるリストの行を変更できる"
  on public.list_items for update to authenticated
  using (public.can_access_list(list_id))
  with check (public.can_access_list(list_id));

-- 削除は、その行を追加した人、リストを作った人、スペースの owner
create policy "list_items: 追加者・作成者・owner が削除"
  on public.list_items for delete to authenticated
  using (
    public.can_access_list(list_id)
    and (
      created_by = auth.uid()
      or public.is_list_creator(list_id)
      or public.is_space_owner(space_id)
    )
  );

grant select, insert, update, delete on public.lists      to authenticated;
grant select, insert, update, delete on public.list_items to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム更新：友達が追加・チェックした内容が、すぐ自分の画面に届くようにする
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.lists, public.list_items;
  end if;
end;
$$;
