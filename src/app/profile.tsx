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
  Stamp,
  TextField,
} from '@/components/ui';
import {
  FontSetOrder,
  FontSets,
  Radius,
  Spacing,
  ThemeOrder,
  Themes,
  type ColorMode,
  type FontSetName,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth, useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import { fetchMyProfile, updateMyProfile } from '@/lib/spaces';
import { supabase } from '@/lib/supabase';
import { loadAllFontSets } from '@/lib/fonts';
import { useAppTheme } from '@/lib/theme-context';
import { SpaceSwitcher } from '@/components/space-switcher';

/** 設定（スペースの切り替え・プロフィール・テーマ・アカウント） */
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

function ThemeSettings() {
  const { theme: current, setTheme, mode, setMode, scheme } = useAppTheme();

  return (
    <Card style={styles.card}>
      <SectionTitle icon="color-palette-outline" title="カラーテーマ" />
      <View style={styles.themes}>
        {ThemeOrder.map((name, i) => {
          const def = Themes[name];
          const p = def[scheme];
          const selected = name === current;
          return (
            <PressableScale
              key={name}
              accessibilityRole="button"
              accessibilityLabel={`カラーテーマ ${def.label}`}
              accessibilityState={{ selected }}
              onPress={() => setTheme(name)}
              scaleTo={0.96}
              style={[
                styles.themeTile,
                { backgroundColor: p.background, borderColor: selected ? p.primary : p.border },
                selected && styles.themeTileSelected,
              ]}>
              {/* 小さな見本：紙の上の札・マーカー・アクセント・差し色 */}
              <View style={[styles.themeCard, { backgroundColor: p.surface, borderColor: p.border }]}>
                <View style={[styles.themeTape, { backgroundColor: p.marker }]} />
                <View style={[styles.themeLine, { backgroundColor: p.text, width: '70%' }]} />
                <View style={[styles.themeLine, { backgroundColor: p.textTertiary, width: '45%' }]} />
                <View style={styles.themeChips}>
                  <View style={[styles.themeChip, { backgroundColor: p.primary }]} />
                  <View style={[styles.themeChip, { backgroundColor: p.accent }]} />
                  <View style={[styles.themeChip, { backgroundColor: p.marker, borderColor: p.line, borderWidth: StyleSheet.hairlineWidth }]} />
                </View>
              </View>
              <View style={styles.themeText}>
                <AppText variant="meta" style={{ color: p.primary }}>
                  {String(i + 1).padStart(2, '0')}
                </AppText>
                <AppText variant="heading" style={{ color: p.text }}>
                  {def.label}
                </AppText>
              </View>
              <AppText variant="small" style={{ color: p.textSecondary }} numberOfLines={2}>
                {def.description}
              </AppText>
              {selected && (
                <PopIn style={styles.themeCheck}>
                  <Stamp label="選択" size={36} color={p.primary} />
                </PopIn>
              )}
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

function FontSettings() {
  const theme = useTheme();
  const { fontSet, setFontSet } = useAppTheme();
  const [previewReady, setPreviewReady] = useState(false);
  const [changing, setChanging] = useState<FontSetName | null>(null);

  // 見本をそれぞれの書体で出すために、ほかの書体も読み込む
  useEffect(() => {
    let alive = true;
    loadAllFontSets().finally(() => {
      if (alive) setPreviewReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  async function choose(next: FontSetName) {
    if (next === fontSet) return;
    setChanging(next);
    await setFontSet(next);
    setChanging(null);
  }

  return (
    <Card style={styles.card}>
      <SectionTitle icon="text-outline" title="書体" />
      <View style={[styles.fonts, { borderColor: theme.border }]}>
        {FontSetOrder.map((name, i) => {
          const def = FontSets[name];
          const selected = name === fontSet;
          return (
            <PressableScale
              key={name}
              accessibilityRole="button"
              accessibilityLabel={`書体 ${def.label}`}
              accessibilityState={{ selected }}
              onPress={() => choose(name)}
              scaleTo={0.98}
              style={[
                styles.fontRow,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                selected && { backgroundColor: theme.primarySoft },
              ]}>
              <View style={styles.flex}>
                <AppText
                  style={[
                    styles.fontName,
                    { color: theme.text },
                    previewReady && { fontFamily: def.names.display },
                  ]}>
                  {def.label}
                </AppText>
                <AppText
                  variant="small"
                  color="textSecondary"
                  style={previewReady ? { fontFamily: def.names.regular } : undefined}>
                  みんなで行った夏の海。 {def.description}
                </AppText>
              </View>
              {changing === name ? (
                <AppText variant="small" color="textTertiary">
                  読み込み中…
                </AppText>
              ) : selected ? (
                <Ionicons name="checkmark" size={22} color={theme.primary} />
              ) : null}
            </PressableScale>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Spacing.three },
  themes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  themeTile: {
    width: '47%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    padding: Spacing.two + 2,
    gap: Spacing.one,
  },
  themeTileSelected: { borderWidth: 2, margin: -1 },
  themeCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.medium, padding: Spacing.two, paddingTop: Spacing.three, gap: 5, marginBottom: Spacing.one },
  themeTape: { position: 'absolute', top: -5, left: 10, width: 34, height: 10, opacity: 0.9, transform: [{ rotate: '-3deg' }] },
  themeLine: { height: 5, borderRadius: 3 },
  themeChips: { flexDirection: 'row', gap: 4, marginTop: 3 },
  themeChip: { width: 16, height: 16, borderRadius: Radius.round },
  themeText: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two },
  themeCheck: { position: 'absolute', top: 6, right: 6 },
  fonts: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.medium, overflow: 'hidden' },
  fontRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    minHeight: 64,
  },
  fontName: { fontSize: 18, lineHeight: 26 },
});
