-- =====================================================================
-- Sharemin フェーズ5：トーク（スペースのグループトーク・1対1 の DM・既読）
--
-- 使い方：0001・0002（とほかのフェーズ）を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- conversations：トークルーム
--   space … スペースのみんなのトーク（スペースごとに 1 つだけ）
--   dm    … 2 人だけのトーク（同じスペースの同じ 2 人で 1 つだけ）
-- ---------------------------------------------------------------------
create type public.conversation_kind as enum ('space', 'dm');

create table public.conversations (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  kind       public.conversation_kind not null,
  -- DM の重複を防ぐための目印（「スペースid:小さい方のid:大きい方のid」）。グループトークは空
  dm_key     text unique,
  created_at timestamptz not null default now(),
  check ((kind = 'dm') = (dm_key is not null))
);

-- グループトークはスペースに 1 つだけ
create unique index conversations_one_space_chat_idx
  on public.conversations (space_id) where kind = 'space';

-- ---------------------------------------------------------------------
-- conversation_members：トークの参加者と「どこまで読んだか」
--   DM    … 作ったときに 2 人分の行ができる（この行が「参加者」の印）
--   group … 読んだときに行ができる（読んだ時刻を覚えるためだけ。参加の判定はスペースのメンバーかどうか）
-- ---------------------------------------------------------------------
create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  last_read_at    timestamptz,
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index conversation_members_user_id_idx on public.conversation_members (user_id);

-- ---------------------------------------------------------------------
-- messages：メッセージ
-- ---------------------------------------------------------------------
create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  -- どのスペースのものか（リアルタイム更新の絞り込みに使う。自動で入る）
  space_id        uuid not null references public.spaces (id) on delete cascade,
  -- 送った人（自動で「ログイン中の自分」になる。なりすましはできない）
  sender_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body            text not null default '',
  -- 写真（アルバムのフェーズで使う予定）
  image_path      text,
  created_at      timestamptz not null default now(),
  edited_at       timestamptz,
  -- 取り消した日時（取り消すと本文は空になる）
  deleted_at      timestamptz,
  check (char_length(body) <= 2000),
  check (deleted_at is not null or char_length(trim(body)) >= 1 or image_path is not null)
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_space_id_idx on public.messages (space_id);

-- ---------------------------------------------------------------------
-- 判定用の関数
-- ---------------------------------------------------------------------

-- このトークを読んでよいか
--   グループトーク：今そのスペースのメンバーなら OK（入った人・抜けた人にすぐ対応できる）
--   DM：今そのスペースのメンバーで、かつ DM の参加者（2 人のどちらか）なら OK
create or replace function public.can_access_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
     where c.id = p_conversation_id
       and public.is_space_member(c.space_id)
       and (
         c.kind = 'space'
         or exists (
           select 1 from public.conversation_members cm
            where cm.conversation_id = c.id and cm.user_id = auth.uid()
         )
       )
  );
$$;

-- このトークに送ってよいか
--   読める上で、DM のときは相手もまだスペースのメンバーであること
--   （相手がスペースを抜けた DM は、読めるけれど送れない）
create or replace function public.can_post_to_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_access_conversation(p_conversation_id)
     and not exists (
       select 1
         from public.conversations c
         join public.conversation_members cm on cm.conversation_id = c.id
        where c.id = p_conversation_id
          and c.kind = 'dm'
          and not exists (
            select 1 from public.space_members m
             where m.space_id = c.space_id and m.user_id = cm.user_id
          )
     );
$$;

-- ---------------------------------------------------------------------
-- メッセージを書くときの自動処理
-- ---------------------------------------------------------------------
create or replace function public.messages_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- 送った人・スペース・時刻は、アプリから何を送られても正しい値にする
    new.sender_id  := auth.uid();
    select c.space_id into new.space_id from public.conversations c where c.id = new.conversation_id;
    new.created_at := now();
    new.edited_at  := null;
    new.deleted_at := null;
    new.body       := trim(new.body);
    return new;
  end if;

  -- UPDATE：変えられるのは本文と「取り消し」だけ
  if old.deleted_at is not null then
    raise exception 'message_deleted';
  end if;

  new.id              := old.id;
  new.conversation_id := old.conversation_id;
  new.space_id        := old.space_id;
  new.sender_id       := old.sender_id;
  new.created_at      := old.created_at;
  new.image_path      := old.image_path;

  if new.deleted_at is not null then
    -- 取り消し：本文と写真を消す
    new.deleted_at := now();
    new.body       := '';
    new.image_path := null;
    new.edited_at  := old.edited_at;
  elsif new.body is distinct from old.body then
    new.body      := trim(new.body);
    new.edited_at := now();
  end if;

  return new;
end;
$$;

create trigger messages_before_write
  before insert or update on public.messages
  for each row execute function public.messages_before_write();

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）
-- ---------------------------------------------------------------------
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;

-- conversations：読めるトークだけ見える（作るのは下の関数から）
create policy "conversations: 読めるトークを見られる"
  on public.conversations for select to authenticated
  using (public.can_access_conversation(id));

-- conversation_members：読めるトークの参加者と既読を見られる（書き込みは下の関数から）
create policy "conversation_members: 読めるトークの行を見られる"
  on public.conversation_members for select to authenticated
  using (public.can_access_conversation(conversation_id));

-- messages：読めるトークのメッセージを読める
create policy "messages: 読めるトークのメッセージを読める"
  on public.messages for select to authenticated
  using (public.can_access_conversation(conversation_id));

-- 送れるトークに、自分として送れる
create policy "messages: 送れるトークに自分として送れる"
  on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_post_to_conversation(conversation_id));

-- 直す・取り消すのは、送った本人だけ
create policy "messages: 送った本人が変更・取り消しできる"
  on public.messages for update to authenticated
  using (sender_id = auth.uid() and public.can_access_conversation(conversation_id))
  with check (sender_id = auth.uid());

grant select on public.conversations        to authenticated;
grant select on public.conversation_members to authenticated;
grant select, insert on public.messages     to authenticated;
-- 変更できる列は本文と取り消しだけ（削除は「取り消し」で行う）
grant update (body, deleted_at) on public.messages to authenticated;

-- ---------------------------------------------------------------------
-- アプリから呼ぶ関数
-- ---------------------------------------------------------------------

-- スペースのグループトークを返す（なければ作る）
create or replace function public.get_space_conversation(p_space_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversation public.conversations;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_space_member(p_space_id) then
    raise exception 'not_a_member';
  end if;

  insert into public.conversations (space_id, kind)
  values (p_space_id, 'space')
  on conflict (space_id) where kind = 'space' do nothing;

  select * into v_conversation
    from public.conversations
   where space_id = p_space_id and kind = 'space';
  return v_conversation;
end;
$$;

-- 同じスペースのメンバーとの DM を返す（なければ作る）
create or replace function public.get_or_create_dm(p_space_id uuid, p_other_user_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me           uuid := auth.uid();
  v_key          text;
  v_conversation public.conversations;
begin
  if v_me is null then
    raise exception 'not_authenticated';
  end if;
  if p_other_user_id is null or p_other_user_id = v_me then
    raise exception 'dm_self';
  end if;
  if not public.is_space_member(p_space_id) then
    raise exception 'not_a_member';
  end if;
  if not exists (
    select 1 from public.space_members m
     where m.space_id = p_space_id and m.user_id = p_other_user_id
  ) then
    raise exception 'dm_not_member';
  end if;

  v_key := p_space_id::text || ':' || least(v_me, p_other_user_id)::text
           || ':' || greatest(v_me, p_other_user_id)::text;

  insert into public.conversations (space_id, kind, dm_key)
  values (p_space_id, 'dm', v_key)
  on conflict (dm_key) do nothing;

  select * into v_conversation from public.conversations where dm_key = v_key;

  insert into public.conversation_members (conversation_id, user_id)
  values (v_conversation.id, v_me), (v_conversation.id, p_other_user_id)
  on conflict do nothing;

  return v_conversation;
end;
$$;

-- トークを「ここまで読んだ」にする
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.can_access_conversation(p_conversation_id) then
    raise exception 'conversation_not_found';
  end if;

  insert into public.conversation_members as cm (conversation_id, user_id, last_read_at)
  values (p_conversation_id, auth.uid(), now())
  on conflict (conversation_id, user_id)
  do update set last_read_at = greatest(coalesce(cm.last_read_at, excluded.last_read_at), excluded.last_read_at);
end;
$$;

-- スペースの中の、自分のトーク一覧（グループトークが先頭、DM は新しい順）
-- 最後のメッセージ・未読の数・DM の相手をまとめて返す。グループトークがなければ作る
create or replace function public.list_my_conversations(p_space_id uuid)
returns table (
  conversation_id  uuid,
  kind             public.conversation_kind,
  other_user_id    uuid,
  last_message_id  uuid,
  last_body        text,
  last_sender_id   uuid,
  last_created_at  timestamptz,
  last_deleted     boolean,
  unread_count     integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  -- グループトークを用意する（メンバーでなければここでエラーになる）
  perform public.get_space_conversation(p_space_id);

  return query
  select
    c.id,
    c.kind,
    other.user_id,
    last.id,
    last.body,
    last.sender_id,
    last.created_at,
    last.deleted_at is not null,
    (
      select count(*)::integer
        from public.messages m
       where m.conversation_id = c.id
         and m.sender_id <> v_me
         and m.deleted_at is null
         and m.created_at > coalesce(
               mine.last_read_at,
               -- グループトークは、スペースに入ってからのメッセージだけを未読にする
               case when c.kind = 'space' then sm.joined_at end,
               '-infinity'::timestamptz
             )
    )
  from public.conversations c
  join public.space_members sm on sm.space_id = c.space_id and sm.user_id = v_me
  left join public.conversation_members mine
         on mine.conversation_id = c.id and mine.user_id = v_me
  left join lateral (
    select cm.user_id from public.conversation_members cm
     where c.kind = 'dm' and cm.conversation_id = c.id and cm.user_id <> v_me
     limit 1
  ) other on true
  left join lateral (
    select m.id, m.body, m.sender_id, m.created_at, m.deleted_at
      from public.messages m
     where m.conversation_id = c.id
     order by m.created_at desc
     limit 1
  ) last on true
  where c.space_id = p_space_id
    and (c.kind = 'space' or (mine.user_id is not null and last.id is not null))
  order by (c.kind = 'space') desc, last.created_at desc nulls last;
end;
$$;

revoke execute on function public.get_space_conversation(uuid)     from public, anon;
revoke execute on function public.get_or_create_dm(uuid, uuid)     from public, anon;
revoke execute on function public.mark_conversation_read(uuid)     from public, anon;
revoke execute on function public.list_my_conversations(uuid)      from public, anon;
grant  execute on function public.get_space_conversation(uuid)     to authenticated;
grant  execute on function public.get_or_create_dm(uuid, uuid)     to authenticated;
grant  execute on function public.mark_conversation_read(uuid)     to authenticated;
grant  execute on function public.list_my_conversations(uuid)      to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム更新：新しいメッセージと既読が、すぐ相手の画面に届くようにする
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.conversation_members;
  end if;
end;
$$;
