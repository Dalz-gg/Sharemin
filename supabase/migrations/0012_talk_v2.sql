-- =====================================================================
-- Sharemin：トークの新機能（写真・返信・リアクション）
--
-- ・写真を送れるようにする（Storage の chat-photos。トークの参加者だけが見られる）
-- ・返信：どのメッセージへの返事かを覚える（reply_to_id）
-- ・リアクション：メッセージに 1 人 1 つ、アイコンで気持ちを付けられる（message_reactions）
-- ・トーク一覧で「写真を送りました」と出せるよう、一覧の関数を作り直す
-- （編集・送信取り消しは 0005 でできるようになっています）
--
-- 使い方：0005_talk.sql まで実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- messages：返信先と写真の大きさの列を足す
-- ---------------------------------------------------------------------
alter table public.messages
  add column reply_to_id  uuid references public.messages (id) on delete set null,
  add column image_width  integer check (image_width is null or image_width between 1 and 10000),
  add column image_height integer check (image_height is null or image_height between 1 and 10000);

-- 写真のファイル名は「スペースID/トークID/ランダムなID.jpg」の形だけ
alter table public.messages
  add constraint messages_image_path_format
  check (image_path is null or image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$');

create index messages_reply_to_idx on public.messages (reply_to_id) where reply_to_id is not null;

-- ---------------------------------------------------------------------
-- message_reactions：リアクション（1 つのメッセージに 1 人 1 つ。付け替えできる）
--   アイコンの種類はアプリと同じ名前だけ（カラフルな絵文字は使わない）
-- ---------------------------------------------------------------------
create table public.message_reactions (
  message_id      uuid not null references public.messages (id) on delete cascade,
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- どのトークのものか（リアルタイム更新の絞り込みに使う。自動で入る）
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  reaction        text not null check (reaction in ('heart', 'thumbs-up', 'happy', 'sad', 'star', 'check')),
  created_at      timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index message_reactions_conversation_idx on public.message_reactions (conversation_id);

-- ---------------------------------------------------------------------
-- メッセージを書くときの自動処理（0005 のものを作り直す）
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

    -- 写真は、このトークのフォルダのものだけ
    if new.image_path is not null
       and new.image_path not like new.space_id::text || '/' || new.conversation_id::text || '/%' then
      raise exception 'message_image_invalid';
    end if;
    if new.image_path is null then
      new.image_width  := null;
      new.image_height := null;
    end if;

    -- 返信先は、同じトークのメッセージだけ
    if new.reply_to_id is not null and not exists (
      select 1 from public.messages m
       where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
    ) then
      raise exception 'reply_not_found';
    end if;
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
  new.image_width     := old.image_width;
  new.image_height    := old.image_height;
  new.reply_to_id     := old.reply_to_id;

  if new.deleted_at is not null then
    -- 取り消し：本文と写真を消し、リアクションも外す
    new.deleted_at   := now();
    new.body         := '';
    new.image_path   := null;
    new.image_width  := null;
    new.image_height := null;
    new.edited_at    := old.edited_at;
    delete from public.message_reactions r where r.message_id = old.id;
  elsif new.body is distinct from old.body then
    new.body      := trim(new.body);
    new.edited_at := now();
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- リアクションを書くときの自動処理
-- ---------------------------------------------------------------------
create or replace function public.message_reactions_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    select m.conversation_id into new.conversation_id from public.messages m where m.id = new.message_id;
  else
    -- 付け替えで変えられるのはアイコンの種類だけ
    new.message_id      := old.message_id;
    new.user_id         := old.user_id;
    new.conversation_id := old.conversation_id;
  end if;
  new.created_at := now();

  -- 取り消したメッセージには付けられない
  if exists (select 1 from public.messages m where m.id = new.message_id and m.deleted_at is not null) then
    raise exception 'message_deleted';
  end if;
  return new;
end;
$$;

create trigger message_reactions_before_write
  before insert or update on public.message_reactions
  for each row execute function public.message_reactions_before_write();

revoke execute on function public.message_reactions_before_write() from public, anon;

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）：リアクション
-- ---------------------------------------------------------------------
alter table public.message_reactions enable row level security;

create policy "message_reactions: 読めるトークのものを見られる"
  on public.message_reactions for select to authenticated
  using (public.can_access_conversation(conversation_id));

create policy "message_reactions: 送れるトークに自分として付けられる"
  on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.can_post_to_conversation(conversation_id));

create policy "message_reactions: 自分のものを付け替えられる"
  on public.message_reactions for update to authenticated
  using (user_id = auth.uid() and public.can_post_to_conversation(conversation_id))
  with check (user_id = auth.uid());

create policy "message_reactions: 自分のものを外せる"
  on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, delete on public.message_reactions to authenticated;
-- アプリの「付け替え」（upsert）は全部の列を送ってくるので、列の権限は付けておく。
-- 実際に変わるのはアイコンの種類だけ（ほかの列は上の自動処理で元の値に戻す）
grant update (message_id, user_id, reaction) on public.message_reactions to authenticated;

-- ---------------------------------------------------------------------
-- Storage：トークの写真（chat-photos。非公開）
-- ファイル名は「スペースID/トークID/ランダムなID.jpg」
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photos', 'chat-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- ファイル名からトークを取り出す（形が違う・スペースが合わないときは null）
create or replace function public.chat_photo_conversation(p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_conversation uuid;
begin
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.jpg$' then
    return null;
  end if;
  select c.id into v_conversation
    from public.conversations c
   where c.id = split_part(p_name, '/', 2)::uuid
     and c.space_id = split_part(p_name, '/', 1)::uuid;
  return v_conversation;
end;
$$;

revoke execute on function public.chat_photo_conversation(text) from public, anon;
grant execute on function public.chat_photo_conversation(text) to authenticated;

create policy "トーク写真：参加者が見られる"
  on storage.objects for select to authenticated
  using (bucket_id = 'chat-photos' and public.can_access_conversation(public.chat_photo_conversation(name)));

create policy "トーク写真：送れる人が追加できる"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-photos' and public.can_post_to_conversation(public.chat_photo_conversation(name)));

create policy "トーク写真：送った本人が削除できる"
  on storage.objects for delete to authenticated
  using (bucket_id = 'chat-photos' and owner_id = auth.uid()::text);

-- ---------------------------------------------------------------------
-- トーク一覧の関数を作り直す（最後のメッセージが写真かどうかを足す）
-- ---------------------------------------------------------------------
drop function public.list_my_conversations(uuid);

create function public.list_my_conversations(p_space_id uuid)
returns table (
  conversation_id  uuid,
  kind             public.conversation_kind,
  other_user_id    uuid,
  last_message_id  uuid,
  last_body        text,
  last_sender_id   uuid,
  last_created_at  timestamptz,
  last_deleted     boolean,
  last_has_image   boolean,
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
    last.image_path is not null,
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
    select m.id, m.body, m.sender_id, m.created_at, m.deleted_at, m.image_path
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

revoke execute on function public.list_my_conversations(uuid) from public, anon;
grant  execute on function public.list_my_conversations(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- リアルタイム更新：リアクションがすぐ相手の画面に届くようにする
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end;
$$;
