import { useEffect, useState } from 'react';

import { AppText, Button, ErrorText, Loading, Screen, TextField } from '@/components/ui';
import { useAuth, useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { fetchMyProfile, updateMyProfile } from '@/lib/spaces';
import { supabase } from '@/lib/supabase';

export default function ProfileScreen() {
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
      <AppText color="textSecondary">ログイン中：{session?.user.email}</AppText>
      <TextField label="表示名" value={displayName} onChangeText={setDisplayName} maxLength={30} />
      <ErrorText message={error} />
      <Button title="保存する" onPress={save} loading={saving} />
      <Button title="ログアウト" variant="danger" onPress={signOut} />
    </Screen>
  );
}
