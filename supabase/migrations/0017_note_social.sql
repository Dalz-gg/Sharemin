-- =====================================================================
-- Sharemin：ノートの共同編集・コメント・いいね
--
-- 使い方：0001〜0016 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
--
--   1. 「メンバー全員」に公開したノートは、メンバー全員で書き直せる（共同編集）
--      ・公開範囲（自分だけ／全員）を変えられるのは、作った人だけ
--   2. ノートにコメントを書ける（読める人だけ）
--   3. ノートに「いいね」できる（1 人 1 回）
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. 共同編集
-- ---------------------------------------------------------------------
create policy "documents: 共有ノートは全員が編集できる"
  on public.documents for update to authenticated
  using (kind = 'note' and visibility = 'space' and public.is_space_member(space_id))
  with check (kind = 'note' and visibility = 'space' and public.is_space_member(space_id));

-- 作った人以外は、公開範囲を変えられない（上の with check でも公開のままに限っているが、念のため）
create or replace function public.documents_keep_note_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind = 'note' and old.created_by <> auth.uid() then
    new.visibility := old.visibility;
  end if;
  return new;
end;
$$;

create trigger documents_keep_note_visibility
  before update on public.documents
  for each row execute function public.documents_keep_note_visibility();

-- ノートを読めるか
create or replace function public.can_read_note(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = p_document_id
      and d.kind = 'note'
      and public.is_space_member(d.space_id)
      and (d.visibility = 'space' or d.created_by = auth.uid())
  );
$$;

revoke execute on function public.can_read_note(uuid) from public, anon;
grant execute on function public.can_read_note(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. コメント
-- ---------------------------------------------------------------------
create table public.note_comments (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  space_id    uuid not null references public.spaces (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (char_length(trim(body)) between 1 and 500),
  created_at  timestamptz not null default now()
);

create index note_comments_document_idx on public.note_comments (document_id, created_at);

-- space_id はノートと同じものにそろえる
create or replace function public.note_comments_fill_space()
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

revoke execute on function public.note_comments_fill_space() from public, anon;

create trigger note_comments_fill_space
  before insert on public.note_comments
  for each row execute function public.note_comments_fill_space();

alter table public.note_comments enable row level security;

create policy "note_comments: ノートを読める人が読める"
  on public.note_comments for select to authenticated
  using (public.can_read_note(document_id));

create policy "note_comments: ノートを読める人が書ける"
  on public.note_comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_read_note(document_id));

-- 消せるのは、書いた本人・ノートを作った人・スペースの owner
create policy "note_comments: 本人かノートの作者か owner が消せる"
  on public.note_comments for delete to authenticated
  using (
    user_id = auth.uid()
    or public.is_space_owner(space_id)
    or exists (select 1 from public.documents d where d.id = document_id and d.created_by = auth.uid())
  );

grant select, insert, delete on public.note_comments to authenticated;

-- ---------------------------------------------------------------------
-- 3. いいね（1 人 1 回）
-- ---------------------------------------------------------------------
create table public.note_likes (
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (document_id, user_id)
);

alter table public.note_likes enable row level security;

create policy "note_likes: ノートを読める人が読める"
  on public.note_likes for select to authenticated
  using (public.can_read_note(document_id));

create policy "note_likes: ノートを読める人が付けられる"
  on public.note_likes for insert to authenticated
  with check (user_id = auth.uid() and public.can_read_note(document_id));

create policy "note_likes: 自分のいいねを外せる"
  on public.note_likes for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on public.note_likes to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム更新：コメント・いいねがすぐ届くように
-- （削除も document_id で絞り込めるよう、行全体を送る）
-- ---------------------------------------------------------------------
alter table public.note_comments replica identity full;
alter table public.note_likes replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.note_comments;
    alter publication supabase_realtime add table public.note_likes;
  end if;
end;
$$;
