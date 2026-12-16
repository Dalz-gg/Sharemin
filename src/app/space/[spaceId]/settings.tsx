import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { SpaceAppearancePicker } from '@/components/space-appearance-picker';
import {
  AppText,
  Button,
  Card,
  ErrorText,
  Icon,
  Screen,
  SectionTitle,
  TextField,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import {
  createInvite,
  deleteSpace,
  removeMember,
  updateSpace,
  type Invite,
  type SpaceMember,
} from '@/lib/spaces';

export default function SpaceSettingsScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, space, members, reload, reloadMembers } = useSpace();
  const [name, setName] = useState(space?.name ?? '');
  const [icon, setIcon] = useState(space?.icon ?? 'home');
  const [color, setColor] = useState(space?.color ?? '');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');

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
      router.dismissTo('/');
    });
  }

  return (
    <Screen>
      <ErrorText message={error} />

      {/* 招待 */}
      <Card style={styles.card}>
        <SectionTitle icon="paper-plane-outline" title="友達を招待" />
        <AppText color="textSecondary" variant="small">
          招待コードは 7 日間、20 人まで使えます。
        </AppText>
        {invite ? (
          <>
            <View style={[styles.codeBox, { backgroundColor: theme.primarySoft }]}>
              <AppText variant="display" color="primary" style={styles.code} selectable>
                {invite.code}
              </AppText>
            </View>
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

      {/* メンバー */}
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
              <Icon
                name={member.role === 'owner' ? 'ribbon-outline' : 'person-outline'}
                size={18}
                color="textSecondary"
              />
              <AppText style={styles.flex} numberOfLines={1}>
                {member.profile?.display_name || '名前なし'}
                {member.user_id === userId ? '（自分）' : ''}
              </AppText>
              <AppText variant="small" color="textTertiary">
                {member.role === 'owner' ? 'オーナー' : 'メンバー'}
              </AppText>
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

      {/* 見た目（オーナーだけ） */}
      {isOwner && (
        <Card style={styles.card}>
          <SectionTitle icon="brush-outline" title="スペースの名前と見た目" />
          <TextField label="名前" value={name} onChangeText={setName} maxLength={30} />
          <SpaceAppearancePicker icon={icon} color={color} onChangeIcon={setIcon} onChangeColor={setColor} />
          <Button title="保存する" variant="secondary" onPress={saveAppearance} loading={busy === 'save'} />
        </Card>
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
  codeBox: { borderRadius: Radius.medium, paddingVertical: Spacing.three },
  code: { letterSpacing: 6, textAlign: 'center' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 48 },
  flex: { flex: 1 },
});
