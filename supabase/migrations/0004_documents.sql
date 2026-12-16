-- =====================================================================
-- Sharemin フェーズ4：メモ・ノート・日記
--
-- 使い方：0001〜0003 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- （0003 はカレンダー用です。このファイルは 0003 がなくても動きます）
-- =====================================================================

-- ---------------------------------------------------------------------
-- documents：メモ・ノート・日記をまとめて入れる表
--   memo  … 短いメモ（ピン留めできる。タイトルはなくてもよい）
--   note  … タイトルつきの長い文書
--   diary … 日記（日付と気分つき。1人1日1件まで）
-- ---------------------------------------------------------------------
create type public.document_kind as enum ('memo', 'note', 'diary');

create table public.documents (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  kind       public.document_kind not null,
  title      text not null default '' check (char_length(title) <= 60),
  body       text not null default '' check (char_length(body) <= 20000),
  -- 日記の気分（アプリ側の気分の名前。日記以外は空）
  mood       text check (mood in ('great', 'good', 'okay', 'tired', 'sad')),
  -- 日記の日付（日記では必ず入れる）
  diary_date date,
  -- メモのピン留め
  pinned     boolean not null default false,
  visibility public.visibility not null default 'space',
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- ノートはタイトル必須、メモは本文必須
  constraint documents_note_needs_title check (kind <> 'note' or char_length(trim(title)) >= 1),
  constraint documents_memo_needs_body check (kind <> 'memo' or char_length(trim(body)) >= 1),
  -- 日記には日付が必要。気分と日付は日記だけ、ピン留めはメモだけ
  constraint documents_diary_needs_date check (kind <> 'diary' or diary_date is not null),
  constraint documents_diary_only_fields check (kind = 'diary' or (mood is null and diary_date is null)),
  constraint documents_pin_only_memo check (kind = 'memo' or not pinned)
);

create index documents_space_kind_idx on public.documents (space_id, kind, updated_at desc);

-- 日記は 1 人 1 日 1 件まで
create unique index documents_one_diary_per_day
  on public.documents (space_id, created_by, diary_date)
  where kind = 'diary';

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- 作ったあとで、スペース・種類・作成者は変えられないようにする
create or replace function public.documents_keep_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.space_id   := old.space_id;
  new.kind       := old.kind;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end;
$$;

create trigger documents_keep_identity
  before update on public.documents
  for each row execute function public.documents_keep_identity();

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）
-- ---------------------------------------------------------------------
alter table public.documents enable row level security;

-- 見られるのは、メンバーかつ（全員に公開 or 自分が書いたもの）
create policy "documents: 見てよいものを読める"
  on public.documents for select to authenticated
  using (public.is_space_member(space_id) and (visibility = 'space' or created_by = auth.uid()));

create policy "documents: メンバーが自分の名前で作れる"
  on public.documents for insert to authenticated
  with check (public.is_space_member(space_id) and created_by = auth.uid());

-- 変更は書いた本人だけ
create policy "documents: 書いた人だけが変更できる"
  on public.documents for update to authenticated
  using (public.is_space_member(space_id) and created_by = auth.uid())
  with check (public.is_space_member(space_id) and created_by = auth.uid());

-- 削除は書いた本人か、スペースの owner（owner は公開されているものだけ）
create policy "documents: 書いた人か owner が削除できる"
  on public.documents for delete to authenticated
  using (
    public.is_space_member(space_id)
    and (
      created_by = auth.uid()
      or (visibility = 'space' and public.is_space_owner(space_id))
    )
  );

grant select, insert, update, delete on public.documents to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム更新：友達が書いたメモや日記が、すぐ自分の画面に届くようにする
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.documents;
  end if;
end;
$$;
