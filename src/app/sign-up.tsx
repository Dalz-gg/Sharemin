import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { FadeInView } from '@/components/motion';
import { AppText, Button, ErrorText, Highlight, PasswordField, Screen, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export default function SignUpScreen() {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signUp() {
    setError(null);
    if (!displayName.trim()) return setError('表示名を入力してください。');
    if (!email.trim()) return setError('メールアドレスを入力してください。');
    if (password.length < 6) return setError('パスワードは 6 文字以上にしてください。');
    if (password !== passwordAgain) return setError('2 つのパスワードが同じになっていません。もう一度入れてください。');

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: displayName.trim() } },
    });
    setLoading(false);

    if (error) return setError(toMessage(error));

    // Supabase の「メール確認」が有効なときは、確認が終わるまでログインできない
    if (!data.session) {
      notify('確認メールを送りました', 'メールのリンクを開いてから、ログインしてください。');
      router.back();
    }
    // 確認が不要な設定なら、このまま自動でスペース一覧に移ります
  }

  return (
    <Screen>
      <FadeInView index={0} style={styles.head}>
        <AppText variant="meta" color="textSecondary">
          SIGN UP — 01
        </AppText>
        <AppText variant="display">
          <Highlight>はじめまして。</Highlight>
        </AppText>
        <AppText color="textSecondary">
          表示名は、スペースの友達に見える名前です。あとから変えられます。
        </AppText>
      </FadeInView>
      <FadeInView index={1}>
        <TextField
          label="表示名"
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="例：ゆうき"
          maxLength={30}
        />
      </FadeInView>
      <FadeInView index={2}>
        <TextField
          label="メールアドレス"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="you@example.com"
        />
      </FadeInView>
      <FadeInView index={3}>
        <PasswordField
          label="パスワード（6 文字以上）"
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
        />
      </FadeInView>
      <FadeInView index={4}>
        <PasswordField
          label="パスワード（確認のため、もう一度）"
          value={passwordAgain}
          onChangeText={setPasswordAgain}
          autoComplete="new-password"
          onSubmitEditing={signUp}
          hint={
            passwordAgain.length > 0 && passwordAgain !== password ? '上のパスワードと同じになっていません' : undefined
          }
        />
      </FadeInView>
      <ErrorText message={error} />
      <FadeInView index={5}>
        <Button title="登録する" onPress={signUp} loading={loading} />
      </FadeInView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: Spacing.one, marginTop: Spacing.two },
});
