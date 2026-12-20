import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { FontSettings, ThemeSettings } from '@/components/appearance-settings';
import { FadeInView } from '@/components/motion';
import { SpaceSwitcher } from '@/components/space-switcher';
import {
  AppText,
  Button,
  Card,
  ErrorText,
  Loading,
  Screen,
  SectionTitle,
  TextField,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth, useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { fetchMyProfile, updateMyProfile } from '@/lib/spaces';
import { supabase } from '@/lib/supabase';

/**
 * スペースの外の設定（スペースがまだ無いときの入口）。
 * スペースの中では、左上＝スペースの切り替え、右上の人＝自分の設定、
 * その左＝スペース設定、に分かれている。
 */
export default function SettingsScreen() {
  const userId = useUserId();
  const { session } = useAuth();
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchMyProfile(userId)
      .then((profile) => setDisplayName(profile?.display_name ?? ''))
      .catch((e) => {
        setError(toMessage(e));
        setDisplayName('');
      });
  }, [userId]);

  async function save() {
    if (!displayName?.trim()) return setError('表示名を入力してください。');
    setError(null);
    setSaving(true);
    try {
      await updateMyProfile(userId, displayName.trim());
      notify('保存しました');
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    if (await confirm('ログアウト', 'ログアウトしますか？', 'ログアウト')) {
      await supabase.auth.signOut();
    }
  }

  if (displayName === null) return <Loading />;

  return (
    <Screen>
      <ErrorText message={error} />

      <FadeInView index={0}>
        <SpaceSwitcher />
      </FadeInView>

      <FadeInView index={0}>
        <Card style={styles.card}>
          <SectionTitle icon="person-outline" title="プロフィール" />
          <TextField
            label="表示名"
            hint="スペースの友達に見える名前です。スペースごとに変えることもできます（スペースの中の、右上の人のアイコンから）。"
            value={displayName}
            onChangeText={setDisplayName}
            maxLength={30}
          />
          <Button title="保存する" variant="secondary" onPress={save} loading={saving} />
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
});
