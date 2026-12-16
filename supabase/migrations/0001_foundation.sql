-- =====================================================================
-- Sharemin フェーズ1：土台（プロフィール・スペース・メンバー・招待）
--
-- 使い方：Supabase ダッシュボードの「SQL Editor」にこのファイルの中身を
-- すべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 共通：updated_at を自動で更新する仕組み
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles：ユーザーのプロフィール（ログイン情報と 1 対 1）
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 30),
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 新しいユーザーが登録されたら、プロフィールを自動で作る
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(new.email, '@', 1),
      ''
    ), 30)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- spaces：スペース（共有グループ）
-- ---------------------------------------------------------------------
create table public.spaces (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(trim(name)) between 1 and 30),
  icon       text not null default 'home' check (char_length(icon) <= 8),
  color      text not null default '#5B7FD6' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger spaces_set_updated_at
  before update on public.spaces
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- space_members：誰がどのスペースに入っているか
-- ---------------------------------------------------------------------
create type public.space_role as enum ('owner', 'member');

create table public.space_members (
  space_id  uuid not null references public.spaces (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      public.space_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

create index space_members_user_id_idx on public.space_members (user_id);

-- ---------------------------------------------------------------------
-- invites：招待コード
-- ---------------------------------------------------------------------
create table public.invites (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null references public.spaces (id) on delete cascade,
  code       text not null unique,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses   int not null default 20 check (max_uses > 0),
  uses       int not null default 0,
  created_at timestamptz not null default now()
);

create index invites_space_id_idx on public.invites (space_id);

-- ---------------------------------------------------------------------
-- 判定用の関数（権限ルールの中で使う）
-- security definer にすることで、権限ルールの中から呼んでも無限ループしない
-- ---------------------------------------------------------------------
create or replace function public.is_space_member(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.space_members m
    where m.space_id = p_space_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_space_owner(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.space_members m
    where m.space_id = p_space_id and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- 自分と同じスペースに入っている人か（プロフィールを見てよいか）
create or replace function public.shares_space_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.space_members a
    join public.space_members b on a.space_id = b.space_id
    where a.user_id = auth.uid() and b.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------------
-- 権限ルール（RLS）
-- ---------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.spaces        enable row level security;
alter table public.space_members enable row level security;
alter table public.invites       enable row level security;

-- profiles：自分と、同じスペースの人だけ見られる。変更は自分だけ
create policy "profiles: 自分と同じスペースの人を読める"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_space_with(id));

create policy "profiles: 自分だけ変更できる"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- spaces：メンバーだけ見られる。変更・削除は owner だけ
-- （作成は下の create_space 関数から行う）
create policy "spaces: メンバーが読める"
  on public.spaces for select to authenticated
  using (public.is_space_member(id));

create policy "spaces: owner が変更できる"
  on public.spaces for update to authenticated
  using (public.is_space_owner(id))
  with check (public.is_space_owner(id));

create policy "spaces: owner が削除できる"
  on public.spaces for delete to authenticated
  using (public.is_space_owner(id));

-- space_members：同じスペースのメンバーが見られる
-- 抜ける（自分の行を消す）か、owner が他の人を外せる
-- （参加は下の join_space_by_code 関数から行う）
create policy "space_members: メンバーが読める"
  on public.space_members for select to authenticated
  using (public.is_space_member(space_id));

create policy "space_members: 自分で抜ける・owner が外せる"
  on public.space_members for delete to authenticated
  using (
    (user_id = auth.uid() and role = 'member')
    or (public.is_space_owner(space_id) and user_id <> auth.uid())
  );

-- invites：メンバーが見られる。作った人か owner が消せる
-- （作成は下の create_invite 関数から行う）
create policy "invites: メンバーが読める"
  on public.invites for select to authenticated
  using (public.is_space_member(space_id));

create policy "invites: 作った人か owner が消せる"
  on public.invites for delete to authenticated
  using (created_by = auth.uid() or public.is_space_owner(space_id));

grant select, update          on public.profiles      to authenticated;
grant select, update, delete  on public.spaces        to authenticated;
grant select, delete          on public.space_members to authenticated;
grant select, delete          on public.invites       to authenticated;

-- ---------------------------------------------------------------------
-- アプリから呼ぶ関数
-- ---------------------------------------------------------------------

-- スペースを作り、作った人を owner として登録する
create or replace function public.create_space(
  p_name  text,
  p_icon  text default 'home',
  p_color text default '#5B7FD6'
)
returns public.spaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space public.spaces;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.spaces (name, icon, color, created_by)
  values (trim(p_name), coalesce(p_icon, 'home'), coalesce(p_color, '#5B7FD6'), auth.uid())
  returning * into v_space;

  insert into public.space_members (space_id, user_id, role)
  values (v_space.id, auth.uid(), 'owner');

  return v_space;
end;
$$;

-- 招待コードを作る（スペースのメンバーなら誰でも作れる）
create or replace function public.create_invite(p_space_id uuid)
returns public.invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.invites;
  v_code   text;
begin
  if not public.is_space_member(p_space_id) then
    raise exception 'not_a_member';
  end if;

  loop
    -- 見間違えにくい文字だけで 8 文字のコードを作る
    select string_agg(
             substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1),
             ''
           )
      into v_code
      from generate_series(1, 8);
    exit when not exists (select 1 from public.invites where code = v_code);
  end loop;

  insert into public.invites (space_id, code, created_by)
  values (p_space_id, v_code, auth.uid())
  returning * into v_invite;

  return v_invite;
end;
$$;

-- 招待コードでスペースに参加する。参加したスペースの id を返す
create or replace function public.join_space_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.invites;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_invite
    from public.invites
   where code = upper(trim(p_code))
   for update;

  if not found then
    raise exception 'invalid_code';
  end if;

  -- すでにメンバーなら、そのままスペースを開く
  if exists (
    select 1 from public.space_members
     where space_id = v_invite.space_id and user_id = auth.uid()
  ) then
    return v_invite.space_id;
  end if;

  if v_invite.expires_at < now() then
    raise exception 'expired_code';
  end if;

  if v_invite.uses >= v_invite.max_uses then
    raise exception 'code_used_up';
  end if;

  insert into public.space_members (space_id, user_id, role)
  values (v_invite.space_id, auth.uid(), 'member');

  update public.invites set uses = uses + 1 where id = v_invite.id;

  return v_invite.space_id;
end;
$$;

revoke execute on function public.create_space(text, text, text) from public, anon;
revoke execute on function public.create_invite(uuid)            from public, anon;
revoke execute on function public.join_space_by_code(text)       from public, anon;
grant  execute on function public.create_space(text, text, text) to authenticated;
grant  execute on function public.create_invite(uuid)            to authenticated;
grant  execute on function public.join_space_by_code(text)       to authenticated;
