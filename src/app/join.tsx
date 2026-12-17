import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorText, Highlight, Screen, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFontNames } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { joinSpaceByCode } from '@/lib/spaces';

/** 招待コードで参加する画面。招待リンク（sharemin://join?code=XXXX）からも開ける */
export default function JoinScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fonts = useFontNames();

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
      <View style={styles.head}>
        <AppText variant="meta" color="textSecondary">
          JOIN — INVITE CODE
        </AppText>
        <AppText variant="display">
          <Highlight>招待コード</Highlight>で参加
        </AppText>
        <AppText color="textSecondary">友達から届いた 8 文字の招待コードを入力してください。</AppText>
      </View>
      <TextField
        label="招待コード"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="AB12CD34"
        maxLength={12}
        onSubmitEditing={submit}
        // コードは等幅の書体で、1 文字ずつ見やすく
        style={{ fontFamily: fonts.mono, fontSize: 20, letterSpacing: 4 }}
      />
      <ErrorText message={error} />
      <Button title="参加する" onPress={submit} loading={loading} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: Spacing.one, marginTop: Spacing.two },
});
