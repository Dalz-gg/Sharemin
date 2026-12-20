import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FontSettings, ThemeSettings } from '@/components/appearance-settings';
import { MemberAvatar } from '@/components/member-avatar';
import { FadeInView } from '@/components/motion';
import {
  AppText,
  Button,
  Card,
  ErrorText,
  Screen,
  SectionTitle,
  TextField,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth, useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { pickIconPhoto, removeIconFile, uploadMemberIcon } from '@/lib/icons';
import { useSpace } from '@/lib/space-context';
import {
  isSettingsMigrationMissing,
  memberDisplayName,
  updateMySpaceProfile,
} from '@/lib/spaces';
import { supabase } from '@/lib/supabase';

/**
 * 自分の設定（ヘッダーの右上、人のアイコンから開く）。
 * そのスペースでのプロフィール（名前・アイコン写真）、アカウント、
 * カラーテーマ、書体。スペースの切り替えはここには置かない（左上から）。
 */
export default function MySettingsScreen() {
  const userId = useUserId();
  const { session } = useAuth();
  const { spaceId, space, members, reloadMembers } = useSpace();
  const me = members.find((m) => m.user_id === userId);
  // 入力欄の中身。まだ触っていなければ、今の名前をそのまま出す
  const [editedNickname, setEditedNickname] = useState<string | null>(null);
  const nickname = editedNickname ?? me?.nickname ?? '';
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // 0015 の SQL が未実行なら、名前・写真はまだ変えられない（ほかの設定は使える）
  const migrationMissing = isSettingsMigrationMissing();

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

  const saveName = () =>
    run('name', async () => {
      const value = nickname.trim();
      // 空にしたら、全体の表示名に戻る
      await updateMySpaceProfile(spaceId, userId, { nickname: value || null });
      await reloadMembers();
      notify('保存しました');
    });

  const changePhoto = () =>
    run('photo', async () => {
      const uri = await pickIconPhoto();
      if (!uri) return;
      const path = await uploadMemberIcon(spaceId, userId, uri);
      try {
        await updateMySpaceProfile(spaceId, userId, { avatar_path: path });
      } catch (e) {
        await removeIconFile(path);
        throw e;
      }
      await removeIconFile(me?.avatar_path);
      await reloadMembers();
      notify('アイコン写真を変えました');
    });

  const removePhoto = () =>
    run('photo', async () => {
      if (!(await confirm('アイコン写真を外す', '写真を外して、名前の頭文字の表示に戻しますか？', '外す'))) return;
      await updateMySpaceProfile(spaceId, userId, { avatar_path: null });
      await removeIconFile(me?.avatar_path);
      await reloadMembers();
    });

  async function signOut() {
    if (await confirm('ログアウト', 'ログアウトしますか？', 'ログアウト')) {
      await supabase.auth.signOut();
    }
  }

  return (
    <Screen>
      <ErrorText message={error} />

      {/* そのスペースでのプロフィール */}
      <FadeInView index={0}>
        <Card style={styles.card}>
          <SectionTitle icon="person-outline" title="プロフィール" />
          <AppText color="textSecondary" variant="small">
            「{space?.name ?? 'このスペース'}」の中での名前とアイコン写真です。ほかのスペースには影響しません。
          </AppText>
          {migrationMissing ? (
            <AppText color="textTertiary" variant="small">
              スペースごとの名前・アイコン写真を使うには、データベースの更新が必要です。0015_space_profiles_icons.sql
              を SQL Editor で実行してください。
            </AppText>
          ) : (
            <>
              <View style={styles.photoRow}>
                <MemberAvatar userId={userId} name={memberDisplayName(me)} size={56} />
                <View style={styles.photoActions}>
                  <Button
                    title={me?.avatar_path ? '写真を変える' : '写真を選ぶ'}
                    icon="image-outline"
                    variant="secondary"
                    compact
                    onPress={changePhoto}
                    loading={busy === 'photo'}
                  />
                  {me?.avatar_path && (
                    <Button title="写真を外す" variant="ghost" compact onPress={removePhoto} loading={busy === 'photo'} />
                  )}
                </View>
              </View>
              <TextField
                label="このスペースでの名前"
                hint={
                  me?.profile?.display_name
                    ? `空にすると、全体の表示名「${me.profile.display_name}」が使われます。`
                    : '空にすると、全体の表示名が使われます。'
                }
                value={nickname}
                onChangeText={setEditedNickname}
                maxLength={30}
                placeholder={me?.profile?.display_name || '名前'}
              />
              <Button title="保存する" variant="secondary" onPress={saveName} loading={busy === 'name'} />
            </>
          )}
        </Card>
      </FadeInView>

      <FadeInView index={1}>
        <ThemeSettings />
      </FadeInView>

      <FadeInView index={2}>
        <FontSettings />
      </FadeInView>

      <FadeInView index={3}>
        <Card style={styles.card}>
          <SectionTitle icon="mail-outline" title="アカウント" />
          <AppText color="textSecondary">{session?.user.email}</AppText>
          <Button title="ログアウト" variant="danger" icon="log-out-outline" onPress={signOut} />
        </Card>
      </FadeInView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  photoActions: { flex: 1, gap: Spacing.two },
});
