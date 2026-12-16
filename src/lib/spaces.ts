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
  profile: Profile | null;
};

export type Invite = {
  id: string;
  space_id: string;
  code: string;
  expires_at: string;
  max_uses: number;
  uses: number;
};

/** 自分が参加しているスペースの一覧（新しい順） */
export async function fetchMySpaces(): Promise<Space[]> {
  const { data, error } = await supabase
    .from('spaces')
    .select('id, name, icon, color, kind, created_by, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function fetchSpace(spaceId: string): Promise<Space | null> {
  const { data, error } = await supabase
    .from('spaces')
    .select('id, name, icon, color, kind, created_by, created_at')
    .eq('id', spaceId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createSpace(name: string, icon: string, color: string, kind: SpaceKind): Promise<Space> {
  const { data, error } = await supabase.rpc('create_space', {
    p_name: name,
    p_icon: icon,
    p_color: color,
    p_kind: kind,
  });
  if (error) throw error;
  return data as Space;
}

export async function updateSpace(
  spaceId: string,
  values: Partial<Pick<Space, 'name' | 'icon' | 'color' | 'kind'>>,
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
    .select('user_id, role, joined_at, profile:profiles(id, display_name, avatar_url)')
    .eq('space_id', spaceId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as SpaceMember[];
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
