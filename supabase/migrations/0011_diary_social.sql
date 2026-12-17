-- =====================================================================
-- Sharemin：日記のコメントとブックマーク
--
-- 使い方：0001〜0010 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 日記へのコメント
--   コメントを読める・書けるのは、その日記を読める人（スペースのメンバーで、日記が公開か自分のもの）
-- ---------------------------------------------------------------------
create table public.diary_comments (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  space_id    uuid not null references public.spaces (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (char_length(trim(body)) between 1 and 500),
  created_at  timestamptz not null default now()
);

create index diary_comments_document_idx on public.diary_comments (document_id, created_at);

-- その日記を読めるか（documents の権限ルールと同じ考え方）
create or replace function public.can_read_diary(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = p_document_id
      and d.kind = 'diary'
      and public.is_space_member(d.space_id)
      and (d.visibility = 'space' or d.created_by = auth.uid())
  );
$$;

revoke execute on function public.can_read_diary(uuid) from public, anon;
grant execute on function public.can_read_diary(uuid) to authenticated;

-- space_id は日記と同じものにそろえる（ちがう値を入れられないように）
create or replace function public.diary_comments_fill_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select d.space_id into new.space_id from public.documents d where d.id = new.document_id;
  return new;
end;
$$;

create trigger diary_comments_fill_space
  before insert on public.diary_comments
  for each row execute function public.diary_comments_fill_space();

alter table public.diary_comments enable row level security;

create policy "diary_comments: 日記を読める人が読める"
  on public.diary_comments for select to authenticated
  using (public.can_read_diary(document_id));

create policy "diary_comments: 日記を読める人が書ける"
  on public.diary_comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_read_diary(document_id));

-- 消せるのは、書いた本人・日記を書いた人・スペースの owner
create policy "diary_comments: 本人か日記の作者か owner が消せる"
  on public.diary_comments for delete to authenticated
  using (
    user_id = auth.uid()
    or public.is_space_owner(space_id)
    or exists (select 1 from public.documents d where d.id = document_id and d.created_by = auth.uid())
  );

grant select, insert, delete on public.diary_comments to authenticated;

-- ---------------------------------------------------------------------
-- 日記のブックマーク（自分だけのしおり。ほかの人には見えない）
-- ---------------------------------------------------------------------
create table public.diary_bookmarks (
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, document_id)
);

alter table public.diary_bookmarks enable row level security;

create policy "diary_bookmarks: 自分のものだけ読める"
  on public.diary_bookmarks for select to authenticated
  using (user_id = auth.uid());

create policy "diary_bookmarks: 読める日記だけ付けられる"
  on public.diary_bookmarks for insert to authenticated
  with check (user_id = auth.uid() and public.can_read_diary(document_id));

create policy "diary_bookmarks: 自分のものを外せる"
  on public.diary_bookmarks for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on public.diary_bookmarks to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム配信（コメント）
-- ---------------------------------------------------------------------
alter table public.diary_comments replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.diary_comments;
  end if;
end;
$$;
