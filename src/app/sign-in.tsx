import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorText, Screen, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { toMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setError(null);
    if (!email.trim() || !password) {
      setError('メールアドレスとパスワードを入力してください。');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    // 成功するとログイン状態が変わり、自動でスペース一覧に移ります
    if (error) setError(toMessage(error));
  }

  return (
    <Screen style={styles.container}>
      <View style={styles.hero}>
        <AppText style={styles.logo}>🫶</AppText>
        <AppText variant="title">Sharemin</AppText>
        <AppText color="textSecondary" style={styles.tagline}>
          友達と、やりたいことも予定も思い出もシェアしよう
        </AppText>
      </View>

      <TextField
        label="メールアドレス"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        placeholder="you@example.com"
      />
      <TextField
        label="パスワード"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={signIn}
      />
      <ErrorText message={error} />
      <Button title="ログイン" onPress={signIn} loading={loading} />

      <Link href="/sign-up" asChild>
        <AppText color="primary" variant="label" style={styles.link}>
          はじめての方は新規登録
        </AppText>
      </Link>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center' },
  hero: { alignItems: 'center', gap: Spacing.one, marginBottom: Spacing.four },
  logo: { fontSize: 56, lineHeight: 68 },
  tagline: { textAlign: 'center' },
  link: { textAlign: 'center', padding: Spacing.two },
});
