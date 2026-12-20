import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { MemberAvatar } from '@/components/member-avatar';
import { FadeInView, PopIn } from '@/components/motion';
import { SpaceAppearancePicker } from '@/components/space-appearance-picker';
import {
  AppText,
  Button,
  Card,
  ErrorText,
  Screen,
  SectionTitle,
  SegmentedControl,
  Tape,
  TextField,
} from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { clearLastSpaceId } from '@/lib/last-space';
import { useSpace } from '@/lib/space-context';
import {
  createInvite,
  deleteSpace,
  removeMember,
  SpaceKindOrder,
  SpaceKinds,
  updateSpace,
  type Invite,
  type SpaceKind,
  type SpaceMember,
} from '@/lib/spaces';

export default function SpaceSettingsScreen() {
  const theme = useTheme();
  const fonts = useFontNames();
  const userId = useUserId();
  const { spaceId, space, members, reload, reloadMembers } = useSpace();
  const [name, setName] = useState(space?.name ?? '');
  const [icon, setIcon] = useState(space?.icon ?? 'home');
  const [color, setColor] = useState(space?.color ?? '');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const kind: SpaceKind = space?.kind ?? 'group';
  const pairFull = kind === 'pair' && members.length >= 2;

  const changeKind = (next: SpaceKind) =>
    run('kind', async () => {
      if (next === kind) return;
      if (next === 'pair' && members.length > 2) throw new Error('pair_too_many');
      await updateSpace(spaceId, { kind: next });
      await reload();
    });

  useFocusEffect(
    useCallback(() => {
      reloadMembers();
    }, [reloadMembers]),
  );

  /** 失敗したらエラーを表示する、ボタン用の共通処理 */
  async function run(key: string, task: () => Promise<void>) {
    setError(null);
    setBusy(key);
    try {
      await task();
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const makeInvite = () =>
    run('invite', async () => {
      setInvite(await createInvite(spaceId));
    });

  async function shareInvite() {
    if (!invite || !space) return;
    const link = Linking.createURL('/join', { queryParams: { code: invite.code } });
    const message =
      `Sharemin のスペース「${space.name}」に招待します！\n` +
      `招待コード：${invite.code}（7日間有効）\n` +
      `アプリの「招待コードで参加」に入力してね。\n${link}`;
    try {
      await Share.share({ message });
    } catch {
      // Web などで共有画面が使えないときは、内容をそのまま表示する
      notify('この内容を友達に送ってください', message);
    }
  }

  const saveAppearance = () =>
    run('save', async () => {
      if (!name.trim()) throw new Error('スペースの名前を入力してください。');
      await updateSpace(spaceId, { name: name.trim(), icon, color });
      await reload();
      notify('保存しました');
    });

  async function kick(member: SpaceMember) {
    const who = member.profile?.display_name || 'このメンバー';
    if (!(await confirm('メンバーを外す', `${who}をスペースから外しますか？`, '外す'))) return;
    await run(`kick-${member.user_id}`, async () => {
      await removeMember(spaceId, member.user_id);
      await reloadMembers();
    });
  }

  async function leave() {
    if (!(await confirm('スペースから抜ける', `「${space?.name}」から抜けますか？`, '抜ける'))) return;
    await run('leave', async () => {
      await removeMember(spaceId, userId);
      clearLastSpaceId(spaceId);
      router.dismissTo('/');
    });
  }

  async function destroy() {
    const ok = await confirm(
      'スペースを削除',
      `「${space?.name}」と、その中のすべてのデータを削除します。元に戻せません。`,
      '削除する',
    );
    if (!ok) return;
    await run('delete', async () => {
      await deleteSpace(spaceId);
      clearLastSpaceId(spaceId);
      router.dismissTo('/');
    });
  }

  return (
    <Screen>
      <ErrorText message={error} />

      {/* 招待 */}
      <FadeInView index={0}>
        <Card style={styles.card}>
          <Tape />
          <SectionTitle icon="paper-plane-outline" title={kind === 'pair' ? '相手を招待' : '友達を招待'} />
          <AppText color="textSecondary" variant="small">
            {kind === 'pair'
              ? '2人用のスペースです。招待コードで相手 1 人が参加できます（7 日間有効）。'
              : '招待コードは 7 日間、20 人まで使えます。'}
          </AppText>
          {pairFull ? (
            <AppText color="textTertiary">メンバーが 2 人そろっているので、これ以上は招待できません。</AppText>
          ) : invite ? (
            <>
              {/* コードを作り直したときも、ぽんっと出す */}
              <PopIn key={invite.code} style={[styles.codeBox, { backgroundColor: theme.background, borderColor: theme.border }]}>
                <AppText variant="meta" color="textSecondary" style={styles.codeLabel}>
                  INVITE CODE
                </AppText>
                {/* 読み間違えないよう、等幅の書体で大きく */}
                <AppText color="primary" style={[styles.code, { fontFamily: fonts.mono }]} selectable>
                  {invite.code}
                </AppText>
              </PopIn>
              <Button title="友達に送る" icon="share-outline" onPress={shareInvite} />
              <Button
                title="別のコードを作る"
                variant="ghost"
                onPress={makeInvite}
                loading={busy === 'invite'}
              />
            </>
          ) : (
            <Button title="招待コードを作る" onPress={makeInvite} loading={busy === 'invite'} />
          )}
        </Card>
      </FadeInView>

      {/* 種類（2人用・グループ） */}
      <FadeInView index={1}>
        <Card style={styles.card}>
          <SectionTitle icon={SpaceKinds[kind].icon} title={`スペースの種類：${SpaceKinds[kind].label}`} />
          <AppText color="textSecondary" variant="small">
            {SpaceKinds[kind].description}
          </AppText>
          {isOwner && (
            <SegmentedControl<SpaceKind>
              value={kind}
              onChange={changeKind}
              options={SpaceKindOrder.map((value) => ({
                value,
                label: SpaceKinds[value].label,
                icon: SpaceKinds[value].icon,
              }))}
            />
          )}
          {isOwner && members.length > 2 && (
            <AppText color="textTertiary" variant="small">
              3 人以上いるので、2人用にはできません。
            </AppText>
          )}
        </Card>
      </FadeInView>

      {/* メンバー */}
      <FadeInView index={2}>
        <Card style={styles.card}>
          <SectionTitle icon="people-outline" title={`メンバー ${members.length}人`} />
          <View>
            {members.map((member, index) => (
              <View
                key={member.user_id}
                style={[
                  styles.memberRow,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                ]}>
                <MemberAvatar userId={member.user_id} name={member.profile?.display_name || '?'} size={32} />
                <View style={styles.flex}>
                  <AppText numberOfLines={1}>
                    {member.profile?.display_name || '名前なし'}
                    {member.user_id === userId ? '（自分）' : ''}
                  </AppText>
                  <AppText variant="meta" color={member.role === 'owner' ? 'primary' : 'textTertiary'}>
                    {member.role === 'owner' ? 'OWNER' : 'MEMBER'}
                  </AppText>
                </View>
                {isOwner && member.user_id !== userId && (
                  <Pressable accessibilityRole="button" onPress={() => kick(member)} hitSlop={8}>
                    <AppText variant="label" color="danger">
                      外す
                    </AppText>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </Card>
      </FadeInView>

      {/* 見た目（オーナーだけ） */}
      {isOwner && (
        <FadeInView index={3}>
          <Card style={styles.card}>
            <SectionTitle icon="brush-outline" title="スペースの名前と見た目" />
            <TextField label="名前" value={name} onChangeText={setName} maxLength={30} />
            <SpaceAppearancePicker icon={icon} color={color} onChangeIcon={setIcon} onChangeColor={setColor} />
            <Button title="保存する" variant="secondary" onPress={saveAppearance} loading={busy === 'save'} />
          </Card>
        </FadeInView>
      )}

      {/* 抜ける・削除 */}
      {isOwner ? (
        <Button
          title="スペースを削除"
          variant="danger"
          icon="trash-outline"
          onPress={destroy}
          loading={busy === 'delete'}
        />
      ) : (
        <Button
          title="スペースから抜ける"
          variant="danger"
          icon="exit-outline"
          onPress={leave}
          loading={busy === 'leave'}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  codeBox: { borderRadius: Radius.large, borderWidth: 1, borderStyle: 'dashed', paddingVertical: Spacing.three, gap: Spacing.one },
  codeLabel: { textAlign: 'center' },
  code: { fontSize: 28, lineHeight: 36, letterSpacing: 6, textAlign: 'center' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56 },
  flex: { flex: 1 },
});
