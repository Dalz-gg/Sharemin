import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeInView, PopIn, PressableScale } from '@/components/motion';
import {
  AppText,
  Button,
  Card,
  ErrorText,
  Loading,
  Screen,
  SectionTitle,
  SegmentedControl,
  TextField,
} from '@/components/ui';
import { Radius, Spacing, ThemeOrder, ThemeSeeds, type ColorMode } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { fetchMyProfile, updateMyProfile } from '@/lib/spaces';
import { supabase } from '@/lib/supabase';
import { useAppTheme } from '@/lib/theme-context';

/** 設定（プロフィール・テーマ・アカウント） */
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
        <Card style={styles.card}>
          <SectionTitle icon="person-outline" title="プロフィール" />
          <TextField
            label="表示名"
            hint="スペースの友達に見える名前です。"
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
        <Card style={styles.card}>
          <SectionTitle icon="mail-outline" title="アカウント" />
          <AppText color="textSecondary">{session?.user.email}</AppText>
          <Button title="ログアウト" variant="danger" icon="log-out-outline" onPress={signOut} />
        </Card>
      </FadeInView>
    </Screen>
  );
}

function ThemeSettings() {
  const theme = useTheme();
  const { theme: current, setTheme, mode, setMode, scheme } = useAppTheme();

  return (
    <Card style={styles.card}>
      <SectionTitle icon="color-palette-outline" title="テーマ" />
      <AppText variant="label" color="textSecondary">
        テーマカラー
      </AppText>
      <View style={styles.swatches}>
        {ThemeOrder.map((name) => {
          const seed = ThemeSeeds[name];
          const color = scheme === 'dark' ? seed.dark : seed.light;
          const selected = name === current;
          return (
            <PressableScale
              key={name}
              accessibilityRole="button"
              accessibilityLabel={`テーマ ${seed.label}`}
              accessibilityState={{ selected }}
              onPress={() => setTheme(name)}
              scaleTo={0.9}
              style={styles.swatch}>
              <View style={[styles.ring, { borderColor: selected ? color : 'transparent' }]}>
                <View style={[styles.dot, { backgroundColor: color }]}>
                  {selected && (
                    <PopIn>
                      <Ionicons name="checkmark" size={20} color={theme.onPrimary} />
                    </PopIn>
                  )}
                </View>
              </View>
              <AppText variant="small" color={selected ? 'text' : 'textSecondary'}>
                {seed.label}
              </AppText>
            </PressableScale>
          );
        })}
      </View>

      <AppText variant="label" color="textSecondary">
        明るさ
      </AppText>
      <SegmentedControl<ColorMode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'system', label: '自動', icon: 'phone-portrait-outline' },
          { value: 'light', label: 'ライト', icon: 'sunny-outline' },
          { value: 'dark', label: 'ダーク', icon: 'moon-outline' },
        ]}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  swatch: { alignItems: 'center', gap: Spacing.one },
  ring: { padding: 3, borderRadius: Radius.pill, borderWidth: 2 },
  dot: { width: 40, height: 40, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
