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
  SpaceBadge,
  TextField,
} from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { pickIconPhoto, removeIconFile, uploadSpaceIcon } from '@/lib/icons';
import { clearLastSpaceId } from '@/lib/last-space';
import { useSpace } from '@/lib/space-context';
import {
  createInvite,
  deleteSpace,
  isSettingsMigrationMissing,
  memberDisplayName,
  removeMember,
  SpaceKindOrder,
  SpaceKinds,
  updateMemberRole,
  updateSpace,
  type Invite,
  type SpaceKind,
  type SpaceMember,
  type SpaceRole,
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
  const ownerCount = members.filter((m) => m.role === 'owner').length;
  // 0015 の SQL が未実行なら、権限の変更とアイコン写真はまだ使えない
  const migrationMissing = isSettingsMigrationMissing();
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
    const who = memberDisplayName(member);
    if (!(await confirm('メンバーを外す', `${who}をスペースから外しますか？`, '外す'))) return;
    await run(`kick-${member.user_id}`, async () => {
      await removeMember(spaceId, member.user_id);
      await reloadMembers();
    });
  }

  /** 権限を変える（owner だけ。自分自身と最後の owner の降格はできない） */
  async function changeRole(member: SpaceMember, role: SpaceRole) {
    const who = memberDisplayName(member);
    const message =
      role === 'owner'
        ? `${who}をオーナーにしますか？スペースの設定や削除ができるようになります。`
        : `${who}をメンバーに戻しますか？スペースの設定や削除ができなくなります。`;
    if (!(await confirm('権限を変える', message, '変える'))) return;
    await run(`role-${member.user_id}`, async () => {
      await updateMemberRole(spaceId, member.user_id, role);
      await reloadMembers();
    });
  }

  /** スペースのアイコン写真を選んで変える（owner だけ） */
  const changeSpacePhoto = () =>
    run('space-photo', async () => {
      const uri = await pickIconPhoto();
      if (!uri) return;
      const path = await uploadSpaceIcon(spaceId, uri);
      try {
        await updateSpace(spaceId, { icon_path: path });
      } catch (e) {
        await removeIconFile(path);
        throw e;
      }
      await removeIconFile(space?.icon_path);
      await reload();
      notify('アイコン写真を変えました');
    });

  /** アイコン写真を外して、記号＋色のアイコンに戻す */
  const removeSpacePhoto = () =>
    run('space-photo', async () => {
      if (!(await confirm('アイコン写真を外す', '写真を外して、記号のアイコンに戻しますか？', '外す'))) return;
      await updateSpace(spaceId, { icon_path: null });
      await removeIconFile(space?.icon_path);
      await reload();
    });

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
              {/* コードを作り直したときも、すっと出す */}
              <PopIn key={invite.code} style={[styles.codeBox, { backgroundColor: theme.primarySoft }]}>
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
          <AppText color="textSecondary" variant="small">
            オーナーはスペースの種類・名前・アイコン、メンバーの権限、スペースの削除ができます。メンバーは招待と、自分のプロフィールの変更ができます。
          </AppText>
          {migrationMissing && (
            <AppText color="textTertiary" variant="small">
              権限の変更とアイコン写真を使うには、データベースの更新が必要です。0015_space_profiles_icons.sql を
              SQL Editor で実行してください。
            </AppText>
          )}
          <View>
            {members.map((member, index) => (
              <View
                key={member.user_id}
                style={[
                  styles.memberRow,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                ]}>
                <MemberAvatar userId={member.user_id} name={memberDisplayName(member)} size={32} />
                <View style={styles.flex}>
                  <AppText numberOfLines={1}>
                    {memberDisplayName(member)}
                    {member.user_id === userId ? '（自分）' : ''}
                  </AppText>
                  <AppText variant="meta" color={member.role === 'owner' ? 'primary' : 'textTertiary'}>
                    {member.role === 'owner' ? 'OWNER（オーナー）' : 'MEMBER（メンバー）'}
                  </AppText>
                </View>
                {isOwner && member.user_id !== userId && !migrationMissing && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      member.role === 'owner' ? 'メンバーに戻す' : 'オーナーにする'
                    }
                    disabled={member.role === 'owner' && ownerCount <= 1}
                    onPress={() => changeRole(member, member.role === 'owner' ? 'member' : 'owner')}
                    hitSlop={8}>
                    <AppText
                      variant="label"
                      color={member.role === 'owner' && ownerCount <= 1 ? 'textTertiary' : 'primary'}>
                      {member.role === 'owner' ? 'メンバーに戻す' : 'オーナーにする'}
                    </AppText>
                  </Pressable>
                )}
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
            {!migrationMissing && (
              <View style={styles.photoRow}>
                {space && (
                  <SpaceBadge icon={icon} color={color} photoPath={space.icon_path} size={56} />
                )}
                <View style={styles.photoActions}>
                  <Button
                    title={space?.icon_path ? 'アイコン写真を変える' : 'アイコン写真を選ぶ'}
                    icon="image-outline"
                    variant="secondary"
                    compact
                    onPress={changeSpacePhoto}
                    loading={busy === 'space-photo'}
                  />
                  {space?.icon_path && (
                    <Button
                      title="写真を外して記号に戻す"
                      variant="ghost"
                      compact
                      onPress={removeSpacePhoto}
                      loading={busy === 'space-photo'}
                    />
                  )}
                </View>
              </View>
            )}
            <AppText color="textSecondary" variant="small">
              {space?.icon_path
                ? 'いまは写真のアイコンです。下の記号と色は、写真を外したときに使われます。'
                : '記号と色のアイコンです。写真にすることもできます。'}
            </AppText>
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
  codeBox: { borderRadius: Radius.medium, borderCurve: 'continuous', paddingVertical: Spacing.three, gap: Spacing.one },
  codeLabel: { textAlign: 'center' },
  code: { fontSize: 28, lineHeight: 36, letterSpacing: 6, textAlign: 'center' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 56 },
  flex: { flex: 1 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  photoActions: { flex: 1, gap: Spacing.two },
});
