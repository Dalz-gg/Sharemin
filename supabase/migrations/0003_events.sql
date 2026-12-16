-- =====================================================================
-- Sharemin フェーズ3：カレンダー（予定・記念日・リマインダー）
--
-- 使い方：0001_foundation.sql と 0002_lists.sql を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- events：予定と記念日
-- ---------------------------------------------------------------------
create type public.event_kind as enum ('event', 'anniversary');
create type public.event_repeat as enum ('none', 'yearly');

create table public.events (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.spaces (id) on delete cascade,
  -- event：予定 / anniversary：記念日（誕生日・付き合った日など）
  kind          public.event_kind not null default 'event',
  title         text not null check (char_length(trim(title)) between 1 and 60),
  note          text not null default '' check (char_length(note) <= 1000),
  location      text not null default '' check (char_length(location) <= 100),
  -- 始まる日時（終日のときは、その日の 0:00（作った人の端末の時刻））
  starts_at     timestamptz not null,
  -- 終わる日時（なくてもよい。あるときは始まりより後）
  ends_at       timestamptz check (ends_at is null or ends_at >= starts_at),
  all_day       boolean not null default false,
  -- none：くり返さない / yearly：毎年（記念日は何も指定しなければ毎年になる）
  repeat        public.event_repeat not null,
  -- 何分前に知らせるか（null：知らせない）。
  -- 終日の予定は 0:00 が基準なので、-540 なら「当日の朝 9 時」になる
  remind_before integer check (remind_before is null or remind_before between -1440 and 43200),
  visibility    public.visibility not null default 'space',
  created_by    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index events_space_starts_idx on public.events (space_id, starts_at);

create trigger events_set_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- くり返しの初期値を決め、作った人とスペースをあとから変えられないようにする
create or replace function public.events_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.repeat is null then
      new.repeat := case when new.kind = 'anniversary' then 'yearly' else 'none' end::public.event_repeat;
    end if;
  else
    new.space_id   := old.space_id;
    new.created_by := old.created_by;
    if new.repeat is null then
      new.repeat := old.repeat;
    end if;
  end if;
  return new;
end;
$$;

create trigger events_before_write
  before insert or update on public.events
  for each row execute function public.events_before_write();

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）
-- ---------------------------------------------------------------------
alter table public.events enable row level security;

-- 見られるのは、メンバーかつ（全員に公開 or 自分の予定）
create policy "events: 見てよい予定を読める"
  on public.events for select to authenticated
  using (public.is_space_member(space_id) and (visibility = 'space' or created_by = auth.uid()));

create policy "events: メンバーが作れる"
  on public.events for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = auth.uid());

-- 変更・削除は、作った人か、スペースの owner（ただし見えている予定だけ）
create policy "events: 作った人か owner が変更できる"
  on public.events for update to authenticated
  using (
    public.is_space_member(space_id)
    and (visibility = 'space' or created_by = auth.uid())
    and (created_by = auth.uid() or public.is_space_owner(space_id))
  )
  with check (
    public.is_space_member(space_id)
    and (visibility = 'space' or created_by = auth.uid())
  );

create policy "events: 作った人か owner が削除できる"
  on public.events for delete to authenticated
  using (
    public.is_space_member(space_id)
    and (visibility = 'space' or created_by = auth.uid())
    and (created_by = auth.uid() or public.is_space_owner(space_id))
  );

grant select, insert, update, delete on public.events to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム更新：友達が追加・変更した予定が、すぐ自分の画面に届くようにする
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.events;
  end if;
end;
$$;
