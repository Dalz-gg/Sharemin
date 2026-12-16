-- =====================================================================
-- Sharemin フェーズ6：アルバム（写真・コメント・いいね）
-- Supabase の SQL Editor に貼り付けて、0001〜0005 のあとに 1 回だけ実行します。
--
-- 写真のファイルは Storage の「photos」バケット（非公開）に、
--   {スペースID}/{アルバムID}/{写真ID}.jpg        … 大きい写真（長い辺 1600px）
--   {スペースID}/{アルバムID}/{写真ID}_thumb.jpg  … 一覧用の小さい写真（長い辺 480px）
-- の名前で保存します。スペースのメンバーだけが見られます。
-- =====================================================================

-- ---------------------------------------------------------------------
-- アルバム
-- ---------------------------------------------------------------------
create table public.albums (
  id             uuid primary key default gen_random_uuid(),
  space_id       uuid not null references public.spaces (id) on delete cascade,
  title          text not null check (char_length(trim(title)) between 1 and 40),
  description    text not null default '' check (char_length(description) <= 200),
  -- 表紙にする写真（空なら一番新しい写真を表紙にする）。下で外部キーを付ける
  cover_photo_id uuid,
  created_by     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index albums_space_idx on public.albums (space_id, created_at desc);

create trigger albums_set_updated_at
  before update on public.albums
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 写真
-- ---------------------------------------------------------------------
create table public.photos (
  id           uuid primary key default gen_random_uuid(),
  album_id     uuid not null references public.albums (id) on delete cascade,
  -- アルバムから自動で入る
  space_id     uuid not null references public.spaces (id) on delete cascade,
  -- Storage の場所（自動で決まる。好きな場所は指定できない）
  storage_path text not null,
  thumb_path   text not null,
  width        integer check (width > 0),
  height       integer check (height > 0),
  caption      text not null default '' check (char_length(caption) <= 200),
  -- 撮影日時（分かれば）
  taken_at     timestamptz,
  uploaded_by  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now()
);

create index photos_album_idx on public.photos (album_id, created_at desc);
create index photos_space_idx on public.photos (space_id, created_at desc);

alter table public.albums
  add constraint albums_cover_photo_fk
  foreign key (cover_photo_id) references public.photos (id) on delete set null;

-- ---------------------------------------------------------------------
-- コメントといいね
-- ---------------------------------------------------------------------
create table public.photo_comments (
  id         uuid primary key default gen_random_uuid(),
  photo_id   uuid not null references public.photos (id) on delete cascade,
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index photo_comments_photo_idx on public.photo_comments (photo_id, created_at);

create table public.photo_likes (
  photo_id   uuid not null references public.photos (id) on delete cascade,
  space_id   uuid not null references public.spaces (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, user_id)
);

create index photo_likes_space_idx on public.photo_likes (space_id);

-- ---------------------------------------------------------------------
-- 自動で入れる値・守るルール（トリガー）
-- ---------------------------------------------------------------------

-- アルバム：表紙はこのアルバムの写真だけ。スペースと作成者は変えられない
create or replace function public.albums_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.space_id   := old.space_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  if new.cover_photo_id is not null and not exists (
    select 1 from public.photos p where p.id = new.cover_photo_id and p.album_id = new.id
  ) then
    raise exception 'cover_not_in_album';
  end if;
  return new;
end;
$$;

create trigger albums_before_write
  before insert or update on public.albums
  for each row execute function public.albums_before_write();

-- 写真：スペース・保存場所・投稿者を自動で決める。あとから変えられるのは説明文だけ
create or replace function public.photos_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space uuid;
begin
  if tg_op = 'INSERT' then
    select a.space_id into v_space from public.albums a where a.id = new.album_id;
    if v_space is null then
      raise exception 'album_not_found';
    end if;
    new.space_id     := v_space;
    new.uploaded_by  := auth.uid();
    new.created_at   := now();
    new.storage_path := v_space::text || '/' || new.album_id::text || '/' || new.id::text || '.jpg';
    new.thumb_path   := v_space::text || '/' || new.album_id::text || '/' || new.id::text || '_thumb.jpg';
  else
    new.album_id     := old.album_id;
    new.space_id     := old.space_id;
    new.storage_path := old.storage_path;
    new.thumb_path   := old.thumb_path;
    new.uploaded_by  := old.uploaded_by;
    new.created_at   := old.created_at;
  end if;
  return new;
end;
$$;

create trigger photos_before_write
  before insert or update on public.photos
  for each row execute function public.photos_before_write();

-- コメント・いいね：スペースは写真から、書いた人は自分に決まる
create or replace function public.photo_reaction_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select p.space_id into new.space_id from public.photos p where p.id = new.photo_id;
  if new.space_id is null then
    raise exception 'photo_not_found';
  end if;
  new.user_id    := auth.uid();
  new.created_at := now();
  return new;
end;
$$;

create trigger photo_comments_before_insert
  before insert on public.photo_comments
  for each row execute function public.photo_reaction_before_insert();

create trigger photo_likes_before_insert
  before insert on public.photo_likes
  for each row execute function public.photo_reaction_before_insert();

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）
-- アルバムはスペースのメンバー全員で共有する（「自分だけ」はなし）
-- ---------------------------------------------------------------------
alter table public.albums enable row level security;
alter table public.photos enable row level security;
alter table public.photo_comments enable row level security;
alter table public.photo_likes enable row level security;

-- アルバムを作った人か、スペースの owner か
create or replace function public.is_album_manager(p_album_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.albums a
    where a.id = p_album_id
      and public.is_space_member(a.space_id)
      and (a.created_by = auth.uid() or public.is_space_owner(a.space_id))
  );
$$;

create policy "albums: メンバーが読める"
  on public.albums for select to authenticated
  using (public.is_space_member(space_id));

create policy "albums: メンバーが自分の名前で作れる"
  on public.albums for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = auth.uid());

create policy "albums: 作った人か owner が変更できる"
  on public.albums for update to authenticated
  using (public.is_space_member(space_id) and (created_by = auth.uid() or public.is_space_owner(space_id)))
  with check (public.is_space_member(space_id));

create policy "albums: 作った人か owner が削除できる"
  on public.albums for delete to authenticated
  using (public.is_space_member(space_id) and (created_by = auth.uid() or public.is_space_owner(space_id)));

create policy "photos: メンバーが読める"
  on public.photos for select to authenticated
  using (public.is_space_member(space_id));

create policy "photos: メンバーが追加できる"
  on public.photos for insert to authenticated
  with check (public.is_space_member(space_id) and uploaded_by = auth.uid());

create policy "photos: 投稿した人が説明文を変更できる"
  on public.photos for update to authenticated
  using (public.is_space_member(space_id) and uploaded_by = auth.uid())
  with check (public.is_space_member(space_id));

create policy "photos: 投稿者・アルバム作成者・owner が削除"
  on public.photos for delete to authenticated
  using (
    public.is_space_member(space_id)
    and (uploaded_by = auth.uid() or public.is_album_manager(album_id))
  );

create policy "photo_comments: メンバーが読める"
  on public.photo_comments for select to authenticated
  using (public.is_space_member(space_id));

create policy "photo_comments: メンバーが書ける"
  on public.photo_comments for insert to authenticated
  with check (public.is_space_member(space_id) and user_id = auth.uid());

create policy "photo_comments: 書いた人か owner が削除できる"
  on public.photo_comments for delete to authenticated
  using (public.is_space_member(space_id) and (user_id = auth.uid() or public.is_space_owner(space_id)));

create policy "photo_likes: メンバーが読める"
  on public.photo_likes for select to authenticated
  using (public.is_space_member(space_id));

create policy "photo_likes: メンバーがいいねできる"
  on public.photo_likes for insert to authenticated
  with check (public.is_space_member(space_id) and user_id = auth.uid());

create policy "photo_likes: 自分のいいねを取り消せる"
  on public.photo_likes for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.albums to authenticated;
grant select, insert, delete on public.photos to authenticated;
grant update (caption) on public.photos to authenticated;
grant select, insert, delete on public.photo_comments to authenticated;
grant select, insert, delete on public.photo_likes to authenticated;

-- ---------------------------------------------------------------------
-- アルバム一覧（写真の枚数と表紙つき）。呼んだ人の権限で動く
-- ---------------------------------------------------------------------
create or replace function public.list_albums(p_space_id uuid)
returns table (
  id uuid,
  space_id uuid,
  title text,
  description text,
  cover_photo_id uuid,
  created_by uuid,
  created_at timestamptz,
  updated_at timestamptz,
  photo_count bigint,
  cover_thumb_path text,
  last_photo_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  select
    a.id, a.space_id, a.title, a.description, a.cover_photo_id, a.created_by, a.created_at, a.updated_at,
    (select count(*) from public.photos p where p.album_id = a.id),
    coalesce(
      (select p.thumb_path from public.photos p where p.id = a.cover_photo_id),
      (select p.thumb_path from public.photos p where p.album_id = a.id order by p.created_at desc limit 1)
    ),
    (select max(p.created_at) from public.photos p where p.album_id = a.id)
  from public.albums a
  where a.space_id = p_space_id
  order by coalesce((select max(p.created_at) from public.photos p where p.album_id = a.id), a.created_at) desc;
$$;

revoke execute on function public.list_albums(uuid) from public, anon;
grant execute on function public.list_albums(uuid) to authenticated;
revoke execute on function public.is_album_manager(uuid) from public, anon;
grant execute on function public.is_album_manager(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Storage：写真ファイルの置き場（非公開）と権限ルール
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- ファイル名の先頭のスペースIDを取り出す（形が違えば null）
create or replace function public.photo_file_space(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_part text := split_part(p_name, '/', 1);
begin
  if v_part ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_part::uuid;
  end if;
  return null;
end;
$$;

-- アップロードしてよいファイル名か（メンバーで、そのスペースのアルバムの中、決まった形の名前）
create or replace function public.can_upload_photo_file(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.photo_file_space(p_name);
  v_album text := split_part(p_name, '/', 2);
begin
  if v_space is null or not public.is_space_member(v_space) then
    return false;
  end if;
  if p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}(_thumb)?\.jpg$' then
    return false;
  end if;
  return exists (select 1 from public.albums a where a.id::text = v_album and a.space_id = v_space);
end;
$$;

-- 削除してよいファイルか（アップロードした人、アルバムを作った人、スペースの owner）
create or replace function public.can_delete_photo_file(p_name text, p_owner text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.photo_file_space(p_name);
  v_album text := split_part(p_name, '/', 2);
begin
  if v_space is null or not public.is_space_member(v_space) then
    return false;
  end if;
  if p_owner = auth.uid()::text or public.is_space_owner(v_space) then
    return true;
  end if;
  return exists (
    select 1 from public.albums a
    where a.id::text = v_album and a.space_id = v_space and a.created_by = auth.uid()
  );
end;
$$;

revoke execute on function public.can_upload_photo_file(text) from public, anon;
grant execute on function public.can_upload_photo_file(text) to authenticated;
revoke execute on function public.can_delete_photo_file(text, text) from public, anon;
grant execute on function public.can_delete_photo_file(text, text) to authenticated;
grant execute on function public.photo_file_space(text) to authenticated;

create policy "写真ファイル：メンバーが見られる"
  on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_space_member(public.photo_file_space(name)));

create policy "写真ファイル：メンバーが追加できる"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.can_upload_photo_file(name));

create policy "写真ファイル：投稿者・作成者・owner が削除"
  on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.can_delete_photo_file(name, owner_id));

-- ---------------------------------------------------------------------
-- リアルタイム配信
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.albums, public.photos, public.photo_comments, public.photo_likes;
  end if;
end;
$$;
