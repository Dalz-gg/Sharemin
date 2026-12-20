import type { IconName } from '@/components/ui';

import { supabase } from './supabase';

/** スペースの種類：2人用（メンバーは 2 人まで）とグループ用 */
export type SpaceKind = 'pair' | 'group';

export const SpaceKinds: Record<SpaceKind, { label: string; section: string; icon: IconName; description: string }> = {
  pair: {
    label: '2人用',
    section: '2人のスペース',
    icon: 'chatbubbles-outline',
    description: 'あなたと相手の 2 人だけのスペースです。3 人目は参加できません。',
  },
  group: {
    label: 'グループ',
    section: 'グループ',
    icon: 'people-outline',
    description: '友達を何人でも招待できるスペースです。',
  },
};

export const SpaceKindOrder: SpaceKind[] = ['pair', 'group'];

export type Space = {
  id: string;
  name: string;
  icon: string;
  color: string;
  /** スペースのアイコン写真（Storage の icons）。null なら記号＋色で表示する */
  icon_path: string | null;
  kind: SpaceKind;
  created_by: string;
  created_at: string;
};

export type SpaceRole = 'owner' | 'member';

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
};

export type SpaceMember = {
  user_id: string;
  role: SpaceRole;
  joined_at: string;
  /** そのスペースでの名前。null なら全体の表示名を使う */
  nickname: string | null;
  /** そのスペースでのアイコン写真（Storage の icons）。null なら頭文字で表示する */
  avatar_path: string | null;
  profile: Profile | null;
};

/** そのスペースで見える名前（スペースごとの名前がなければ全体の表示名） */
export function memberDisplayName(member: SpaceMember | undefined | null): string {
  return member?.nickname?.trim() || member?.profile?.display_name || '名前なし';
}

// ---------------------------------------------------------------------
// 0015（スペースごとのプロフィール・アイコン写真・権限）の未実行への備え
// 列がまだ無いデータベースでも、従来の表示のまま壊れずに動くようにする
// ---------------------------------------------------------------------
let settingsMigrationMissing = false;

/** 0015 の SQL がまだ実行されていないと分かったか（設定画面の案内に使う） */
export function isSettingsMigrationMissing(): boolean {
  return settingsMigrationMissing;
}

/** 「列が無い」系のエラーか（0015 未実行のときに出る） */
function isMissingColumnError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  const message = e?.message ?? '';
  return (
    e?.code === '42703' ||
    e?.code === 'PGRST204' ||
    /column .* does not exist/i.test(message) ||
    /Could not find the '.*' column/i.test(message)
  );
}

export type Invite = {
  id: string;
  space_id: string;
  code: string;
  expires_at: string;
  max_uses: number;
  uses: number;
};

/** 自分が参加しているスペースの一覧（新しい順） */
const SPACE_COLUMNS = 'id, name, icon, color, icon_path, kind, created_by, created_at';
const SPACE_COLUMNS_LEGACY = 'id, name, icon, color, kind, created_by, created_at';

export async function fetchMySpaces(): Promise<Space[]> {
  const { data, error } = await supabase
    .from('spaces')
    .select(SPACE_COLUMNS)
    .order('created_at', { ascending: false });
  if (!error) return (data ?? []) as Space[];
  if (!isMissingColumnError(error)) throw error;
  // 0015 未実行：アイコン写真なしとして従来どおり読む
  settingsMigrationMissing = true;
  const legacy = await supabase
    .from('spaces')
    .select(SPACE_COLUMNS_LEGACY)
    .order('created_at', { ascending: false });
  if (legacy.error) throw legacy.error;
  return (legacy.data ?? []).map((space) => ({ ...space, icon_path: null })) as Space[];
}

export async function fetchSpace(spaceId: string): Promise<Space | null> {
  const { data, error } = await supabase
    .from('spaces')
    .select(SPACE_COLUMNS)
    .eq('id', spaceId)
    .maybeSingle();
  if (!error) return data as Space | null;
  if (!isMissingColumnError(error)) throw error;
  settingsMigrationMissing = true;
  const legacy = await supabase
    .from('spaces')
    .select(SPACE_COLUMNS_LEGACY)
    .eq('id', spaceId)
    .maybeSingle();
  if (legacy.error) throw legacy.error;
  return legacy.data ? ({ ...legacy.data, icon_path: null } as Space) : null;
}

export async function createSpace(name: string, icon: string, color: string, kind: SpaceKind): Promise<Space> {
  const { data, error } = await supabase.rpc('create_space', {
    p_name: name,
    p_icon: icon,
    p_color: color,
    p_kind: kind,
  });
  if (error) throw error;
  const created = data as Space;
  return { ...created, icon_path: created.icon_path ?? null };
}

export async function updateSpace(
  spaceId: string,
  values: Partial<Pick<Space, 'name' | 'icon' | 'color' | 'icon_path' | 'kind'>>,
): Promise<void> {
  const { error } = await supabase.from('spaces').update(values).eq('id', spaceId);
  if (error) throw error;
}

export async function deleteSpace(spaceId: string): Promise<void> {
  const { error } = await supabase.from('spaces').delete().eq('id', spaceId);
  if (error) throw error;
}

export async function fetchMembers(spaceId: string): Promise<SpaceMember[]> {
  const { data, error } = await supabase
    .from('space_members')
    .select('user_id, role, joined_at, nickname, avatar_path, profile:profiles(id, display_name, avatar_url)')
    .eq('space_id', spaceId)
    .order('joined_at', { ascending: true });
  if (!error) return (data ?? []) as unknown as SpaceMember[];
  if (!isMissingColumnError(error)) throw error;
  // 0015 未実行：スペースごとの名前・写真なしとして従来どおり読む
  settingsMigrationMissing = true;
  const legacy = await supabase
    .from('space_members')
    .select('user_id, role, joined_at, profile:profiles(id, display_name, avatar_url)')
    .eq('space_id', spaceId)
    .order('joined_at', { ascending: true });
  if (legacy.error) throw legacy.error;
  return (legacy.data ?? []).map((member) => ({
    ...member,
    nickname: null,
    avatar_path: null,
  })) as unknown as SpaceMember[];
}

/** そのスペースでの自分の名前・アイコン写真を保存する（null で全体のプロフィールに戻る） */
export async function updateMySpaceProfile(
  spaceId: string,
  userId: string,
  values: Partial<Pick<SpaceMember, 'nickname' | 'avatar_path'>>,
): Promise<void> {
  const { error } = await supabase
    .from('space_members')
    .update(values)
    .eq('space_id', spaceId)
    .eq('user_id', userId);
  if (error) throw error;
}

/** メンバーの権限を変える（owner だけ。自分自身と最後の owner の降格は DB 側でも止める） */
export async function updateMemberRole(spaceId: string, userId: string, role: SpaceRole): Promise<void> {
  const { error } = await supabase
    .from('space_members')
    .update({ role })
    .eq('space_id', spaceId)
    .eq('user_id', userId);
  if (error) throw error;
}

/** メンバーを外す（自分を指定するとスペースから抜ける） */
export async function removeMember(spaceId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('space_members')
    .delete()
    .eq('space_id', spaceId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function createInvite(spaceId: string): Promise<Invite> {
  const { data, error } = await supabase.rpc('create_invite', { p_space_id: spaceId });
  if (error) throw error;
  return data as Invite;
}

/** 招待コードで参加し、参加したスペースの id を返す */
export async function joinSpaceByCode(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_space_by_code', { p_code: code });
  if (error) throw error;
  return data as string;
}

export async function fetchMyProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateMyProfile(userId: string, displayName: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', userId);
  if (error) throw error;
}
