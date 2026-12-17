import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LogoMark } from '@/components/logo';
import { FadeInView, PopIn } from '@/components/motion';
import { AppText, Button, Card, ErrorText, Highlight, Rule, Screen, Tape, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

/** 今日の日付（「2026.12.17 — THU」の形） */
function todayLabel() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const week = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} — ${week}`;
}

export default function SignInScreen() {
  const theme = useTheme();
  const fonts = useFontNames();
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
      {/* 表紙：テープで貼った紙に、明朝の大きなタイトル */}
      <FadeInView index={0}>
        <Card style={styles.cover}>
          <Tape />
          <View style={styles.metaRow}>
            <AppText variant="meta" color="textSecondary">
              No.001
            </AppText>
            <AppText variant="meta" color="textSecondary">
              {todayLabel()}
            </AppText>
          </View>
          <View style={styles.titleRow}>
            <PopIn delay={120}>
              <LogoMark size={44} />
            </PopIn>
            <AppText style={[styles.title, { fontFamily: fonts.display, color: theme.text }]}>Sharemin</AppText>
          </View>
          <AppText variant="title">
            友達と、
            <Highlight>やりたいことも</Highlight>
            {'\n'}予定も思い出も。
          </AppText>
          <Rule style={styles.rule} />
          <AppText variant="small" color="textSecondary">
            リスト・カレンダー・ノート・トーク・アルバムを、スペースの仲間と 1 冊の手帳のように。
          </AppText>
        </Card>
      </FadeInView>

      <View style={styles.form}>
        <FadeInView index={1}>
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
        <FadeInView index={2}>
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
        <FadeInView index={3}>
          <Button title="ログイン" onPress={signIn} loading={loading} />
        </FadeInView>
      </View>

      <FadeInView index={4} style={styles.footer}>
        <AppText color="textSecondary" variant="small">
          はじめての方は
        </AppText>
        <Link href="/sign-up">
          <AppText color="primary" variant="label" style={[styles.link, { borderBottomColor: theme.primary }]}>
            新規登録
          </AppText>
        </Link>
      </FadeInView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center' },
  cover: { gap: Spacing.three, marginTop: Spacing.four },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { fontSize: 44, lineHeight: 56, letterSpacing: 1 },
  rule: { borderStyle: 'dashed' },
  form: { gap: Spacing.three },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
    padding: Spacing.two,
  },
  link: { borderBottomWidth: 1 },
});
