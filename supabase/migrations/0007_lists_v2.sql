-- =====================================================================
-- Sharemin：リストの作り直し（やりたいこと・TODO）
--
-- ・やりたいこと（wishes）：スペースのみんなで共有するカード。種類・表紙画像・場所（地図）・
--   期限（日時 / いつか）・リンク・通知・完了済み
-- ・TODO（todos）：メンバーそれぞれの TODO。お互いに見られて、コメント・リアクションができる。
--   優先度（3 段階）・並び順・期限・リマインダー・「自分だけ」
-- ・前の「リスト」（lists / list_items）の中身は、新しい形にコピーします
--   （前のテーブルは消さずに残します）
--
-- 使い方：0006_albums.sql まで実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- やりたいこと
-- ---------------------------------------------------------------------
create type public.wish_category as enum (
  'do',        -- やりたい
  'buy',       -- 買いたい
  'go',        -- 行きたい
  'eat',       -- 食べたい
  'read',      -- 読みたい
  'watch',     -- 観たい
  'listen',    -- 聴きたい
  'quit',      -- やめたい
  'celebrate', -- 祝いたい
  'custom'     -- ○○たい（自分で名前を付ける）
);

create table public.wishes (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.spaces (id) on delete cascade,
  category      public.wish_category not null default 'do',
  custom_label  text not null default '' check (char_length(custom_label) <= 20),
  title         text not null check (char_length(trim(title)) between 1 and 100),
  note          text not null default '' check (char_length(note) <= 2000),
  url           text not null default '' check (char_length(url) <= 500),
  place_name    text not null default '' check (char_length(place_name) <= 100),
  place_address text not null default '' check (char_length(place_address) <= 200),
  price         integer check (price is null or price >= 0),
  -- 表紙の画像（Storage の wish-covers に置いたファイルの名前）
  cover_path    text check (cover_path is null or char_length(cover_path) <= 200),
  due_date      date,
  due_time      time,
  someday       boolean not null default false,
  -- 通知：期限の何分前か（時刻なしのときは、その日の 0:00 が基準。-540 なら当日の朝9時）
  remind_before integer,
  done          boolean not null default false,
  done_at       timestamptz,
  done_by       uuid references public.profiles (id) on delete set null,
  created_by    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint wishes_someday_check check (not (someday and due_date is not null)),
  constraint wishes_time_check check (due_time is null or due_date is not null),
  constraint wishes_remind_check check (remind_before is null or due_date is not null),
  -- 表紙は、そのスペースのフォルダのファイルだけ
  constraint wishes_cover_check check (cover_path is null or cover_path like space_id::text || '/%')
);

create index wishes_space_idx on public.wishes (space_id, done, created_at desc);

create trigger wishes_set_updated_at
  before update on public.wishes
  for each row execute function public.set_updated_at();

-- 完了日時の記録。スペースと作った人は変えられないようにする
create or replace function public.wishes_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.space_id   := old.space_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  if tg_op = 'INSERT' then
    -- SQL Editor からのコピー（auth.uid() が無い）では、渡された値を残す
    if new.done then
      new.done_at := coalesce(new.done_at, now());
      new.done_by := coalesce(auth.uid(), new.done_by);
    else
      new.done_at := null;
      new.done_by := null;
    end if;
  elsif new.done is distinct from old.done then
    if new.done then
      new.done_at := now();
      new.done_by := auth.uid();
    else
      new.done_at := null;
      new.done_by := null;
    end if;
  else
    new.done_at := old.done_at;
    new.done_by := old.done_by;
  end if;

  return new;
end;
$$;

create trigger wishes_before_write
  before insert or update on public.wishes
  for each row execute function public.wishes_before_write();

alter table public.wishes enable row level security;

create policy "wishes: メンバーが読める"
  on public.wishes for select to authenticated
  using (public.is_space_member(space_id));

create policy "wishes: メンバーが追加できる"
  on public.wishes for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = auth.uid());

-- やりたいことはみんなのもの：メンバーなら誰でも書き足し・完了にできる
create policy "wishes: メンバーが変更できる"
  on public.wishes for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

create policy "wishes: 作った人か owner が削除できる"
  on public.wishes for delete to authenticated
  using (
    public.is_space_member(space_id)
    and (created_by = auth.uid() or public.is_space_owner(space_id))
  );

grant select, insert, update, delete on public.wishes to authenticated;

-- ---------------------------------------------------------------------
-- やりたいことの表紙画像（Storage の wish-covers。非公開）
-- ファイル名は「スペースID/ランダムなID.jpg」
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wish-covers', 'wish-covers', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- ファイル名の先頭のスペースIDを取り出す（形が違えば null）
create or replace function public.wish_cover_space(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.jpg$' then
    return split_part(p_name, '/', 1)::uuid;
  end if;
  return null;
end;
$$;

revoke execute on function public.wish_cover_space(text) from public, anon;
grant execute on function public.wish_cover_space(text) to authenticated;

create policy "やりたいこと表紙：メンバーが見られる"
  on storage.objects for select to authenticated
  using (bucket_id = 'wish-covers' and public.is_space_member(public.wish_cover_space(name)));

create policy "やりたいこと表紙：メンバーが追加できる"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'wish-covers' and public.is_space_member(public.wish_cover_space(name)));

create policy "やりたいこと表紙：追加した人か owner が削除"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'wish-covers'
    and public.is_space_member(public.wish_cover_space(name))
    and (owner_id = auth.uid()::text or public.is_space_owner(public.wish_cover_space(name)))
  );

-- ---------------------------------------------------------------------
-- TODO
-- ---------------------------------------------------------------------
create table public.todos (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.spaces (id) on delete cascade,
  owner_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title         text not null check (char_length(trim(title)) between 1 and 100),
  note          text not null default '' check (char_length(note) <= 1000),
  -- 優先度：1 = 高、2 = 中、3 = 低
  priority      smallint not null default 2 check (priority between 1 and 3),
  -- 並び順（小さいほど上）。追加したときは自動で一番下になる
  position      double precision,
  due_date      date,
  due_time      time,
  remind_before integer,
  -- true なら自分だけが見られる
  is_private    boolean not null default false,
  done          boolean not null default false,
  done_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint todos_time_check check (due_time is null or due_date is not null),
  constraint todos_remind_check check (remind_before is null or due_date is not null)
);

create index todos_space_owner_idx on public.todos (space_id, owner_id, done, position);

create trigger todos_set_updated_at
  before update on public.todos
  for each row execute function public.set_updated_at();

create or replace function public.todos_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.position is null then
      select coalesce(max(t.position), 0) + 1 into new.position
        from public.todos t
       where t.space_id = new.space_id and t.owner_id = new.owner_id;
    end if;
    new.done_at := case when new.done then coalesce(new.done_at, now()) end;
  else
    new.space_id   := old.space_id;
    new.owner_id   := old.owner_id;
    new.created_at := old.created_at;
    if new.position is null then
      new.position := old.position;
    end if;
    if new.done is distinct from old.done then
      new.done_at := case when new.done then now() end;
    else
      new.done_at := old.done_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger todos_before_write
  before insert or update on public.todos
  for each row execute function public.todos_before_write();

-- この TODO を見てよいか（スペースのメンバーで、自分だけの TODO なら持ち主だけ）
create or replace function public.can_see_todo(p_todo_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.todos t
     where t.id = p_todo_id
       and public.is_space_member(t.space_id)
       and (not t.is_private or t.owner_id = auth.uid())
  );
$$;

-- この TODO の持ち主か
create or replace function public.is_todo_owner(p_todo_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.todos t where t.id = p_todo_id and t.owner_id = auth.uid());
$$;

revoke execute on function public.can_see_todo(uuid) from public, anon;
grant execute on function public.can_see_todo(uuid) to authenticated;
revoke execute on function public.is_todo_owner(uuid) from public, anon;
grant execute on function public.is_todo_owner(uuid) to authenticated;

alter table public.todos enable row level security;

create policy "todos: メンバーが読める（非公開は本人のみ）"
  on public.todos for select to authenticated
  using (public.is_space_member(space_id) and (not is_private or owner_id = auth.uid()));

create policy "todos: 自分の TODO を追加できる"
  on public.todos for insert to authenticated
  with check (public.is_space_member(space_id) and owner_id = auth.uid());

create policy "todos: 持ち主が変更できる"
  on public.todos for update to authenticated
  using (owner_id = auth.uid() and public.is_space_member(space_id))
  with check (owner_id = auth.uid() and public.is_space_member(space_id));

create policy "todos: 持ち主が削除できる"
  on public.todos for delete to authenticated
  using (owner_id = auth.uid());

grant select, insert, update, delete on public.todos to authenticated;

-- 並び替え：渡した順番に position を 1, 2, 3… と付け直す（自分の TODO だけ変わる）
create or replace function public.reorder_todos(p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.todos t
     set position = o.ord
    from unnest(p_ids) with ordinality as o (id, ord)
   where t.id = o.id and t.owner_id = auth.uid();
$$;

revoke execute on function public.reorder_todos(uuid[]) from public, anon;
grant execute on function public.reorder_todos(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- TODO へのコメント・リアクション
-- ---------------------------------------------------------------------
create table public.todo_comments (
  id         uuid primary key default gen_random_uuid(),
  todo_id    uuid not null references public.todos (id) on delete cascade,
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index todo_comments_todo_idx on public.todo_comments (todo_id, created_at);
create index todo_comments_space_idx on public.todo_comments (space_id);

create table public.todo_reactions (
  todo_id    uuid not null references public.todos (id) on delete cascade,
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- いいね・すてき・がんばれ・えらい・おつかれ
  kind       text not null check (kind in ('like', 'love', 'cheer', 'great', 'thanks')),
  created_at timestamptz not null default now(),
  primary key (todo_id, user_id, kind)
);

create index todo_reactions_space_idx on public.todo_reactions (space_id);

-- space_id を TODO から自動で入れる
create or replace function public.todo_children_set_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select t.space_id into new.space_id from public.todos t where t.id = new.todo_id;
  return new;
end;
$$;

create trigger todo_comments_set_space
  before insert on public.todo_comments
  for each row execute function public.todo_children_set_space();

create trigger todo_reactions_set_space
  before insert on public.todo_reactions
  for each row execute function public.todo_children_set_space();

alter table public.todo_comments  enable row level security;
alter table public.todo_reactions enable row level security;

create policy "todo_comments: 見える TODO のコメントを読める"
  on public.todo_comments for select to authenticated
  using (public.can_see_todo(todo_id));

create policy "todo_comments: 見える TODO にコメントできる"
  on public.todo_comments for insert to authenticated
  with check (public.can_see_todo(todo_id) and user_id = auth.uid());

create policy "todo_comments: 書いた人か TODO の持ち主が削除"
  on public.todo_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_todo_owner(todo_id));

create policy "todo_reactions: 見える TODO のものを読める"
  on public.todo_reactions for select to authenticated
  using (public.can_see_todo(todo_id));

create policy "todo_reactions: 見える TODO にリアクションできる"
  on public.todo_reactions for insert to authenticated
  with check (public.can_see_todo(todo_id) and user_id = auth.uid());

create policy "todo_reactions: 自分のリアクションを消せる"
  on public.todo_reactions for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on public.todo_comments  to authenticated;
grant select, insert, delete on public.todo_reactions to authenticated;

-- ---------------------------------------------------------------------
-- 前の「リスト」の中身をコピーする
-- ・やりたいこと・欲しいもの（メンバー全員に公開のリスト）→ やりたいこと（欲しいものは「買いたい」）
--   ※「自分だけ」のリストの項目は、共有になってしまうのでコピーしません（前のテーブルに残ります）
-- ・TODO → 担当の人（いなければ追加した人）の TODO。「自分だけ」のリストはリストを作った人の
--   「自分だけ」の TODO にする
-- ---------------------------------------------------------------------
insert into public.wishes
  (space_id, category, title, note, url, place_name, price, due_date, done, done_at, done_by, created_by, created_at)
select
  i.space_id,
  case l.kind when 'want' then 'buy'::public.wish_category else 'do'::public.wish_category end,
  i.title, left(i.note, 2000), i.url, i.place_name, i.price, i.due_date,
  i.done, i.done_at, i.done_by, i.created_by, i.created_at
from public.list_items i
join public.lists l on l.id = i.list_id
where l.kind in ('wish', 'want') and l.visibility = 'space';

insert into public.todos
  (space_id, owner_id, title, note, position, due_date, is_private, done, done_at, created_at)
select
  i.space_id,
  case when l.visibility = 'private' then l.created_by else coalesce(i.assignee_id, i.created_by) end,
  i.title, i.note,
  row_number() over (
    partition by i.space_id,
      case when l.visibility = 'private' then l.created_by else coalesce(i.assignee_id, i.created_by) end
    order by i.created_at
  ),
  i.due_date,
  l.visibility = 'private',
  i.done, i.done_at, i.created_at
from public.list_items i
join public.lists l on l.id = i.list_id
where l.kind = 'todo';

-- ---------------------------------------------------------------------
-- リアルタイム更新
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime
      add table public.wishes, public.todos, public.todo_comments, public.todo_reactions;
  end if;
end;
$$;
