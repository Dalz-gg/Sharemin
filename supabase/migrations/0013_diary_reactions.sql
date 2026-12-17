-- =====================================================================
-- Sharemin：日記の気分・コメントへのリアクション
--
-- 使い方：0001〜0012 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
--
--   ・気分（日記）とコメントに、1 人 1 つアイコンでリアクションできる（付け替え・取り消しもできる）
--   ・気分へのリアクションは、本文が非公開の日記にもできる（気分が見えていれば）
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. みんなの気分：日記の id も返すようにする（リアクションに使う）
--    返す列が変わるので、いったん消してから作り直す
-- ---------------------------------------------------------------------
drop function if exists public.space_moods(uuid, date, date);

create function public.space_moods(p_space_id uuid, p_from date, p_to date)
returns table (id uuid, user_id uuid, diary_date date, mood text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.created_by, d.diary_date, d.mood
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

-- 日記の気分が見えるか（本文が非公開でも、気分を見せる設定なら見える）
create or replace function public.can_see_mood(p_document_id uuid)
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
      and (d.visibility = 'space' or d.share_mood or d.created_by = auth.uid())
  );
$$;

revoke execute on function public.can_see_mood(uuid) from public, anon;
grant execute on function public.can_see_mood(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. リアクション
--   comment_id が空 … 気分（日記）へのリアクション
--   comment_id あり … コメントへのリアクション
-- ---------------------------------------------------------------------
create table public.diary_reactions (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  comment_id  uuid references public.diary_comments (id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reaction    text not null check (reaction in ('heart', 'thumbs-up', 'happy', 'sad', 'star', 'check')),
  created_at  timestamptz not null default now()
);

-- 1 人 1 つまで
create unique index diary_reactions_one_per_diary
  on public.diary_reactions (document_id, user_id) where comment_id is null;
create unique index diary_reactions_one_per_comment
  on public.diary_reactions (comment_id, user_id) where comment_id is not null;
create index diary_reactions_document_idx on public.diary_reactions (document_id);

-- コメントへのリアクションは、日記の id をコメントのものにそろえる
create or replace function public.diary_reactions_fill_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.comment_id is not null then
    select c.document_id into new.document_id from public.diary_comments c where c.id = new.comment_id;
  end if;
  return new;
end;
$$;

revoke execute on function public.diary_reactions_fill_document() from public, anon;

create trigger diary_reactions_fill_document
  before insert on public.diary_reactions
  for each row execute function public.diary_reactions_fill_document();

alter table public.diary_reactions enable row level security;

create policy "diary_reactions: 見える人が読める"
  on public.diary_reactions for select to authenticated
  using (
    case when comment_id is null
      then public.can_see_mood(document_id)
      else public.can_read_diary(document_id)
    end
  );

create policy "diary_reactions: 見える人が付けられる"
  on public.diary_reactions for insert to authenticated
  with check (
    user_id = auth.uid()
    and case when comment_id is null
      then public.can_see_mood(document_id)
      else public.can_read_diary(document_id)
    end
  );

create policy "diary_reactions: 自分のものを外せる"
  on public.diary_reactions for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on public.diary_reactions to authenticated;

-- ---------------------------------------------------------------------
-- 3. リアルタイム配信
-- ---------------------------------------------------------------------
alter table public.diary_reactions replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.diary_reactions;
  end if;
end;
$$;
