-- =====================================================================
-- Sharemin：設定まわりの再編（スペースごとのプロフィール・アイコン写真・権限）
--
-- ・space_members に nickname（そのスペースでの名前）と
--   avatar_path（そのスペースでのアイコン写真）を追加します。
--   未設定のときは、全体のプロフィール（profiles.display_name）を使います。
-- ・spaces に icon_path（スペースのアイコン写真）を追加します。
--   未設定のときは、今までの記号＋色のアイコンを使います。
-- ・アイコン写真は Storage の「icons」（非公開）に置きます。
--   ファイル名は「スペースID/member/ユーザーID/ランダムなID.jpg」か
--   「スペースID/space/ランダムなID.jpg」です。
-- ・権限：owner がほかのメンバーを owner / member に変更できます。
--   自分自身の降格と、最後の owner の降格はできません。
--   自分の名前・写真は自分だけが変えられます（owner でも他人の分は変えられません）。
--
-- 使い方：0001〜0014 を実行済みの Supabase で、
-- SQL Editor にこのファイルの中身をすべて貼り付けて「Run」を押します。1回だけ実行してください。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 列の追加
-- ---------------------------------------------------------------------
alter table public.space_members
  add column if not exists nickname text
    check (nickname is null or char_length(trim(nickname)) between 1 and 30);
alter table public.space_members
  add column if not exists avatar_path text
    check (avatar_path is null or char_length(avatar_path) <= 200);
alter table public.spaces
  add column if not exists icon_path text
    check (icon_path is null or char_length(icon_path) <= 200);

-- ---------------------------------------------------------------------
-- space_members の更新ルール
-- ---------------------------------------------------------------------
-- 更新できるのは、自分の行（名前・写真）と、owner によるほかの人の行（権限）。
-- どちらを変えてよいかは、下のトリガーで細かく確かめます。
drop policy if exists "space_members: 自分と owner が更新できる" on public.space_members;
create policy "space_members: 自分と owner が更新できる"
  on public.space_members for update to authenticated
  using (user_id = auth.uid() or public.is_space_owner(space_id))
  with check (user_id = auth.uid() or public.is_space_owner(space_id));

grant update on public.space_members to authenticated;

-- 変更の内容を確かめる（自己昇格・詰み・他人のプロフィール変更を防ぐ）
create or replace function public.space_members_guard_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owners int;
begin
  -- どのスペースの・誰の行かは変えられない
  new.space_id  := old.space_id;
  new.user_id   := old.user_id;
  new.joined_at := old.joined_at;

  -- 名前・写真を変えられるのは本人だけ
  if (new.nickname is distinct from old.nickname
      or new.avatar_path is distinct from old.avatar_path)
     and old.user_id <> auth.uid() then
    raise exception 'profile_not_editable';
  end if;

  -- 権限を変えられるのは owner だけ。自分自身の権限は変えられない
  -- （自分で owner になる自己昇格も、自分を降格して詰むのも防ぐ）
  if new.role is distinct from old.role then
    if not public.is_space_owner(old.space_id) or old.user_id = auth.uid() then
      raise exception 'role_change_not_allowed';
    end if;
    -- 最後の owner は降格できない
    if old.role = 'owner' and new.role = 'member' then
      select count(*) into v_owners
        from public.space_members m
       where m.space_id = old.space_id and m.role = 'owner';
      if v_owners <= 1 then
        raise exception 'last_owner';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists space_members_guard_update on public.space_members;
create trigger space_members_guard_update
  before update on public.space_members
  for each row execute function public.space_members_guard_update();

-- ---------------------------------------------------------------------
-- Storage：アイコン写真の置き場（非公開）と権限ルール
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('icons', 'icons', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

-- ファイル名の先頭のスペースIDを取り出す（形が違えば null）
create or replace function public.icon_file_space(p_name text)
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

-- このファイルを置いたり消したりしてよいか
-- ・member/ユーザーID/… は、そのユーザー本人（スペースのメンバーであること）
-- ・space/… は、そのスペースの owner
create or replace function public.can_write_icon_file(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_space uuid := public.icon_file_space(p_name);
  v_kind  text := split_part(p_name, '/', 2);
begin
  if v_space is null then
    return false;
  end if;
  if v_kind = 'member' then
    if p_name !~ '^[0-9a-f-]{36}/member/[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' then
      return false;
    end if;
    return split_part(p_name, '/', 3) = auth.uid()::text
       and public.is_space_member(v_space);
  end if;
  if v_kind = 'space' then
    if p_name !~ '^[0-9a-f-]{36}/space/[0-9a-f-]{36}\.jpg$' then
      return false;
    end if;
    return public.is_space_owner(v_space);
  end if;
  return false;
end;
$$;

revoke execute on function public.icon_file_space(text) from public, anon;
grant execute on function public.icon_file_space(text) to authenticated;
revoke execute on function public.can_write_icon_file(text) from public, anon;
grant execute on function public.can_write_icon_file(text) to authenticated;

drop policy if exists "アイコン写真：メンバーが見られる" on storage.objects;
create policy "アイコン写真：メンバーが見られる"
  on storage.objects for select to authenticated
  using (bucket_id = 'icons' and public.is_space_member(public.icon_file_space(name)));

drop policy if exists "アイコン写真：本人と owner が追加できる" on storage.objects;
create policy "アイコン写真：本人と owner が追加できる"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'icons' and public.can_write_icon_file(name));

drop policy if exists "アイコン写真：本人と owner が削除できる" on storage.objects;
create policy "アイコン写真：本人と owner が削除できる"
  on storage.objects for delete to authenticated
  using (bucket_id = 'icons' and public.can_write_icon_file(name));
