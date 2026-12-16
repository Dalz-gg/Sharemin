-- =====================================================================
-- Sharemin：スペースの種類（2人用・グループ用）
-- Supabase の SQL Editor に貼り付けて、0008 までのあとに 1 回だけ実行します。
--
-- ・2人用（pair）：メンバーは 2 人まで。3 人目は招待コードでも参加できない
-- ・グループ用（group）：人数の制限なし（今あるスペースはすべてグループ用になる）
-- ・種類はスペースを作るときに選び、あとから owner が変えられる
--   （3 人以上いるスペースは 2人用にできない）
-- =====================================================================

create type public.space_kind as enum ('pair', 'group');

alter table public.spaces
  add column kind public.space_kind not null default 'group';

-- 2人用のスペースに 3 人目が入らないようにする
create or replace function public.space_members_check_pair()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- 同じスペースへの参加が同時に起きても数え間違えないよう、スペースの行をロックする
  perform 1 from public.spaces s where s.id = new.space_id and s.kind = 'pair' for update;
  if found and (select count(*) from public.space_members m where m.space_id = new.space_id) >= 2 then
    raise exception 'pair_full';
  end if;
  return new;
end;
$$;

create trigger space_members_check_pair
  before insert on public.space_members
  for each row execute function public.space_members_check_pair();

-- 3 人以上いるスペースを 2人用に変えられないようにする
create or replace function public.spaces_check_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'pair' and old.kind is distinct from 'pair'
     and (select count(*) from public.space_members m where m.space_id = new.id) > 2 then
    raise exception 'pair_too_many';
  end if;
  return new;
end;
$$;

create trigger spaces_check_kind
  before update of kind on public.spaces
  for each row execute function public.spaces_check_kind();

-- スペースを作る関数に「種類」を足す（前の形は消して作り直す）
drop function public.create_space(text, text, text);

create function public.create_space(
  p_name  text,
  p_icon  text default 'home',
  p_color text default '#5B7FD6',
  p_kind  public.space_kind default 'group'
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

  insert into public.spaces (name, icon, color, kind, created_by)
  values (trim(p_name), coalesce(p_icon, 'home'), coalesce(p_color, '#5B7FD6'), coalesce(p_kind, 'group'), auth.uid())
  returning * into v_space;

  insert into public.space_members (space_id, user_id, role)
  values (v_space.id, auth.uid(), 'owner');

  return v_space;
end;
$$;

revoke execute on function public.create_space(text, text, text, public.space_kind) from public, anon;
grant execute on function public.create_space(text, text, text, public.space_kind) to authenticated;
revoke execute on function public.space_members_check_pair() from public, anon;
revoke execute on function public.spaces_check_kind() from public, anon;
