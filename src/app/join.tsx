import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AppText, Button, ErrorText, Screen, TextField } from '@/components/ui';
import { toMessage } from '@/lib/errors';
import { joinSpaceByCode } from '@/lib/spaces';

/** 招待コードで参加する画面。招待リンク（sharemin://join?code=XXXX）からも開ける */
export default function JoinScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    const trimmed = code.replace(/\s/g, '').toUpperCase();
    if (trimmed.length !== 8) return setError('招待コードは 8 文字です。');
    setLoading(true);
    try {
      const spaceId = await joinSpaceByCode(trimmed);
      router.dismissTo({ pathname: '/space/[spaceId]', params: { spaceId } });
    } catch (e) {
      setError(toMessage(e));
      setLoading(false);
    }
  }

  return (
    <Screen>
      <AppText color="textSecondary">友達から届いた 8 文字の招待コードを入力してください。</AppText>
      <TextField
        label="招待コード"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="例：AB12CD34"
        maxLength={12}
        onSubmitEditing={submit}
      />
      <ErrorText message={error} />
      <Button title="参加する" onPress={submit} loading={loading} />
    </Screen>
  );
}
