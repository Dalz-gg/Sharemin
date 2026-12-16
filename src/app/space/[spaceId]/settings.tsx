import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ErrorText, Screen, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import {
  createInvite,
  deleteSpace,
  fetchMembers,
  removeMember,
  updateSpace,
  type Invite,
  type SpaceMember,
} from '@/lib/spaces';

export default function SpaceSettingsScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, space, reload } = useSpace();
  const [members, setMembers] = useState<SpaceMember[]>([]);
  const [name, setName] = useState(space?.name ?? '');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');

  const loadMembers = useCallback(async () => {
    try {
      setMembers(await fetchMembers(spaceId));
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      loadMembers();
    }, [loadMembers]),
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

  const saveName = () =>
    run('name', async () => {
      if (!name.trim()) throw new Error('スペースの名前を入力してください。');
      await updateSpace(spaceId, { name: name.trim() });
      await reload();
      notify('保存しました');
    });

  async function kick(member: SpaceMember) {
    const who = member.profile?.display_name || 'このメンバー';
    if (!(await confirm('メンバーを外す', `${who}をスペースから外しますか？`, '外す'))) return;
    await run(`kick-${member.user_id}`, async () => {
      await removeMember(spaceId, member.user_id);
      await loadMembers();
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
      <Card>
        <AppText variant="heading">友達を招待</AppText>
        <AppText color="textSecondary" variant="small">
          招待コードは 7 日間、20 人まで使えます。
        </AppText>
        {invite ? (
          <View style={styles.section}>
            <AppText style={[styles.code, { color: theme.primary }]} selectable>
              {invite.code}
            </AppText>
            <Button title="友達に送る" onPress={shareInvite} />
            <Button
              title="別のコードを作る"
              variant="secondary"
              onPress={makeInvite}
              loading={busy === 'invite'}
            />
          </View>
        ) : (
          <View style={styles.section}>
            <Button title="招待コードを作る" onPress={makeInvite} loading={busy === 'invite'} />
          </View>
        )}
      </Card>

      {/* メンバー */}
      <Card>
        <AppText variant="heading">メンバー {members.length}人</AppText>
        <View style={styles.section}>
          {members.map((member) => (
            <View key={member.user_id} style={styles.memberRow}>
              <AppText style={styles.flex} numberOfLines={1}>
                {member.profile?.display_name || '名前なし'}
                {member.user_id === userId ? '（自分）' : ''}
              </AppText>
              <AppText variant="small" color="textSecondary">
                {member.role === 'owner' ? 'オーナー' : 'メンバー'}
              </AppText>
              {isOwner && member.user_id !== userId && (
                <AppText
                  variant="label"
                  color="danger"
                  accessibilityRole="button"
                  onPress={() => kick(member)}>
                  外す
                </AppText>
              )}
            </View>
          ))}
        </View>
      </Card>

      {/* スペースの名前（オーナーだけ） */}
      {isOwner && (
        <Card>
          <AppText variant="heading">スペースの名前</AppText>
          <View style={styles.section}>
            <TextField label="名前" value={name} onChangeText={setName} maxLength={30} />
            <Button
              title="名前を保存"
              variant="secondary"
              onPress={saveName}
              loading={busy === 'name'}
            />
          </View>
        </Card>
      )}

      {/* 抜ける・削除 */}
      {isOwner ? (
        <Button title="スペースを削除" variant="danger" onPress={destroy} loading={busy === 'delete'} />
      ) : (
        <Button title="スペースから抜ける" variant="danger" onPress={leave} loading={busy === 'leave'} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two, marginTop: Spacing.three },
  code: { fontSize: 32, lineHeight: 40, fontWeight: '700', letterSpacing: 4, textAlign: 'center' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 36 },
  flex: { flex: 1 },
});
