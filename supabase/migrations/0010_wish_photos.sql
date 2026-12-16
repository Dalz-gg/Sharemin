-- =====================================================================
-- Sharemin：やりたいことに写真を何枚も付けられるようにする
--
-- ・wish_photos：やりたいことの写真（並び順つき）。1 枚目が表紙になる
-- ・wishes.cover_path は「1 枚目の写真」に自動でそろえる（一覧のカードはこれを使う）
-- ・前に付けた表紙は、1 枚目の写真としてコピーします
-- ・写真のファイルは、表紙と同じ Storage の wish-covers に置きます
--
-- 使い方：0007_lists_v2.sql まで実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

create table public.wish_photos (
  id         uuid primary key default gen_random_uuid(),
  wish_id    uuid not null references public.wishes (id) on delete cascade,
  space_id   uuid not null references public.spaces (id) on delete cascade,
  path       text not null check (char_length(path) <= 200),
  position   integer not null default 0,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- ファイルは、そのスペースのフォルダのものだけ
  constraint wish_photos_path_space_check check (path like space_id::text || '/%')
);

create index wish_photos_wish_idx on public.wish_photos (wish_id, position, created_at);
create index wish_photos_space_idx on public.wish_photos (space_id);

-- space_id をやりたいことから自動で入れる。変更できるのは並び順だけ
create or replace function public.wish_photos_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    select w.space_id into new.space_id from public.wishes w where w.id = new.wish_id;
  else
    new.wish_id    := old.wish_id;
    new.space_id   := old.space_id;
    new.path       := old.path;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

create trigger wish_photos_before_write
  before insert or update on public.wish_photos
  for each row execute function public.wish_photos_before_write();

-- 写真が変わったら、やりたいことの表紙（cover_path）を 1 枚目にそろえる
create or replace function public.wish_photos_sync_cover()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wish uuid := coalesce(new.wish_id, old.wish_id);
begin
  update public.wishes w
     set cover_path = (
       select p.path from public.wish_photos p
        where p.wish_id = v_wish
        order by p.position, p.created_at
        limit 1
     )
   where w.id = v_wish
     and w.cover_path is distinct from (
       select p.path from public.wish_photos p
        where p.wish_id = v_wish
        order by p.position, p.created_at
        limit 1
     );
  return null;
end;
$$;

create trigger wish_photos_sync_cover
  after insert or update or delete on public.wish_photos
  for each row execute function public.wish_photos_sync_cover();

alter table public.wish_photos enable row level security;

create policy "wish_photos: メンバーが見られる"
  on public.wish_photos for select to authenticated
  using (public.is_space_member(space_id));

create policy "wish_photos: メンバーが追加できる"
  on public.wish_photos for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = auth.uid());

-- やりたいことはみんなのもの：並び替え・外すのはメンバーなら誰でもできる
create policy "wish_photos: メンバーが並び替えできる"
  on public.wish_photos for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

create policy "wish_photos: メンバーが外せる"
  on public.wish_photos for delete to authenticated
  using (public.is_space_member(space_id));

grant select, insert, delete on public.wish_photos to authenticated;
grant update (position) on public.wish_photos to authenticated;

-- 前に付けた表紙を、1 枚目の写真としてコピーする
insert into public.wish_photos (wish_id, space_id, path, position, created_by, created_at)
select w.id, w.space_id, w.cover_path, 0, w.created_by, w.updated_at
  from public.wishes w
 where w.cover_path is not null;

-- リアルタイム更新
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.wish_photos;
  end if;
end;
$$;
