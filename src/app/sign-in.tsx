import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Logo } from '@/components/logo';
import { FadeInView, PopIn } from '@/components/motion';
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
        <PopIn>
          <Logo size={64} />
        </PopIn>
        <FadeInView index={1}>
          <AppText color="textSecondary" style={styles.tagline}>
            友達と、やりたいことも予定も思い出も。
          </AppText>
        </FadeInView>
      </View>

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
        <TextField
          label="パスワード"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          onSubmitEditing={signIn}
        />
      </FadeInView>
      <ErrorText message={error} />
      <FadeInView index={4}>
        <Button title="ログイン" onPress={signIn} loading={loading} />
      </FadeInView>

      <FadeInView index={5} style={styles.footer}>
        <AppText color="textSecondary" variant="small">
          はじめての方は
        </AppText>
        <Link href="/sign-up">
          <AppText color="primary" variant="label">
            新規登録
          </AppText>
        </Link>
      </FadeInView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center' },
  hero: { alignItems: 'center', gap: Spacing.two, marginBottom: Spacing.five },
  tagline: { textAlign: 'center' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
    padding: Spacing.two,
  },
});
