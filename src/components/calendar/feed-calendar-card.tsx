/**
 * カレンダーの設定：照会カレンダー（iCloud の公開カレンダー・Google の iCal リンクなど）
 * Web 版でも、スマホのアプリでも使える。リンクと予定は自分にだけ見える。
 */
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText, Button, Card, ErrorText, Icon, IconButton, SectionTitle, TextField } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  type CalendarFeed,
  createCalendarFeed,
  deleteCalendarFeed,
  fetchCalendarFeeds,
  testCalendarFeed,
  updateCalendarFeed,
} from '@/lib/calendar-feeds';
import { CalendarColorChoices, type CalendarColorKey, resolveCalendarColor } from '@/lib/calendar-settings';
import { confirm } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';

export function FeedCalendarCard() {
  const theme = useTheme();
  const [feeds, setFeeds] = useState<CalendarFeed[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  /** 追加・確認の結果（「◯件の予定を読み込めました」など） */
  const [result, setResult] = useState<{ id: string; message: string; ok: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      setFeeds(await fetchCalendarFeeds());
    } catch (e) {
      setError(toMessage(e));
      setFeeds([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchCalendarFeeds().then(
      (list) => active && setFeeds(list),
      (e) => {
        if (!active) return;
        const message = toMessage(e);
        setError(
          /calendar_feeds|schema cache|does not exist/i.test(message)
            ? 'この機能を使うには、Supabase で 0016_calendar_feeds.sql を実行してください（README を参照）。'
            : message,
        );
        setFeeds([]);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function check(feed: CalendarFeed) {
    setResult({ id: feed.id, message: '読み込んでいます…', ok: true });
    try {
      const count = await testCalendarFeed(feed);
      setResult({ id: feed.id, message: `読み込めました（前後の数か月で ${count} 件の予定）。`, ok: true });
    } catch (e) {
      setResult({ id: feed.id, message: toMessage(e), ok: false });
    }
  }

  async function update(feed: CalendarFeed, values: Partial<Pick<CalendarFeed, 'color' | 'visible'>>) {
    setFeeds((list) => list?.map((f) => (f.id === feed.id ? { ...f, ...values } : f)) ?? null);
    try {
      await updateCalendarFeed(feed.id, values);
    } catch (e) {
      setError(toMessage(e));
      load();
    }
  }

  async function remove(feed: CalendarFeed) {
    const ok = await confirm('照会カレンダーを外す', `「${feed.name}」をカレンダーに出さないようにしますか？`, '外す');
    if (!ok) return;
    try {
      await deleteCalendarFeed(feed.id);
      setFeeds((list) => list?.filter((f) => f.id !== feed.id) ?? null);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  return (
    <Card style={styles.card}>
      <SectionTitle icon="link-outline" title="照会カレンダー（iCloud など）" />
      <AppText variant="small" color="textSecondary">
        iCloud の「公開カレンダー」や Google カレンダーの「iCal 形式の非公開 URL」を登録すると、その予定をこのカレンダーに重ねて表示します（読むだけで、変更はしません）。Web 版でも使えます。
      </AppText>
      <AppText variant="small" color="textTertiary">
        リンクと予定はあなたにだけ見え、スペースの友達には見えません。
      </AppText>

      {feeds?.map((feed) => {
        const color = resolveCalendarColor((feed.color ?? 'theme') as CalendarColorKey, theme.primary);
        return (
          <View key={feed.id} style={[styles.feed, { borderColor: theme.border }]}>
            <View style={styles.feedRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${feed.name}の色を変える`}
                hitSlop={8}
                onPress={() => update(feed, { color: nextColor(feed.color) })}
                style={[styles.dot, { backgroundColor: color }]}
              />
              <View style={styles.flex}>
                <AppText numberOfLines={1}>{feed.name}</AppText>
                <AppText variant="small" color="textTertiary" numberOfLines={1}>
                  {hostOf(feed.url)}
                </AppText>
              </View>
              <Switch
                accessibilityLabel={`${feed.name}を表示`}
                value={feed.visible}
                onValueChange={(visible) => update(feed, { visible })}
                trackColor={{ false: theme.border, true: theme.primary }}
                thumbColor={theme.surface}
                {...({ activeThumbColor: theme.surface } as object)}
                ios_backgroundColor={theme.border}
              />
            </View>
            <View style={styles.feedActions}>
              <Button title="読み込みを確かめる" icon="refresh-outline" variant="ghost" compact onPress={() => check(feed)} />
              <IconButton name="trash-outline" label={`${feed.name}を外す`} color="textSecondary" size={20} onPress={() => remove(feed)} />
            </View>
            {result?.id === feed.id && (
              <AppText variant="small" color={result.ok ? 'textSecondary' : 'danger'}>
                {result.message}
              </AppText>
            )}
          </View>
        );
      })}

      <ErrorText message={error} />

      {adding ? (
        <AddFeedForm
          onCancel={() => setAdding(false)}
          onAdded={(feed) => {
            setAdding(false);
            setFeeds((list) => [...(list ?? []), feed]);
            check(feed);
          }}
        />
      ) : (
        <Button title="リンクを追加" icon="add" variant="secondary" onPress={() => setAdding(true)} />
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => setShowHelp((v) => !v)}
        style={({ pressed }) => [styles.helpToggle, pressed && { opacity: 0.6 }]}>
        <Icon name="help-circle-outline" size={18} color="textSecondary" />
        <AppText variant="label" color="textSecondary" style={styles.flex}>
          リンクの調べ方
        </AppText>
        <Icon name={showHelp ? 'chevron-up' : 'chevron-down'} size={16} color="textTertiary" />
      </Pressable>
      {showHelp && (
        <View style={styles.help}>
          <AppText variant="label">iPhone（iCloud）</AppText>
          <AppText variant="small" color="textSecondary">
            「カレンダー」アプリ → 下の「カレンダー」→ 読み込みたいカレンダーの右の「i」→「公開カレンダー」をオン →「リンクを共有」→「コピー」。
          </AppText>
          <AppText variant="label">Google カレンダー</AppText>
          <AppText variant="small" color="textSecondary">
            パソコンで Google カレンダーの「設定」→ 左で読み込みたいカレンダー →「カレンダーの統合」→「iCal 形式の非公開 URL」をコピー。
          </AppText>
          <AppText variant="small" color="textTertiary">
            このリンクを知っている人は予定を見られます。ほかの人には送らないでください。見られたくなくなったら、iPhone では「公開カレンダー」をオフにするとリンクが使えなくなります。
          </AppText>
        </View>
      )}
    </Card>
  );
}

function AddFeedForm({ onCancel, onAdded }: { onCancel: () => void; onAdded: (feed: CalendarFeed) => void }) {
  const theme = useTheme();
  const [name, setName] = useState('iCloud');
  const [url, setUrl] = useState('');
  const [color, setColor] = useState<CalendarColorKey>('teal');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!name.trim()) return setError('名前を入れてください。');
    setSaving(true);
    setError(null);
    try {
      onAdded(await createCalendarFeed({ name, url, color: color === 'theme' ? null : color }));
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.form, { borderColor: theme.border }]}>
      <TextField label="名前" value={name} onChangeText={setName} maxLength={40} placeholder="例：iCloud・仕事" />
      <TextField
        label="リンク"
        value={url}
        onChangeText={setUrl}
        placeholder="webcal://… または https://…"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        hint="iPhone のカレンダーでコピーしたリンクを貼り付けます"
      />
      <View style={styles.colors}>
        {CalendarColorChoices.map((choice) => {
          const c = resolveCalendarColor(choice.key, theme.primary);
          const selected = choice.key === color;
          return (
            <Pressable
              key={choice.key}
              accessibilityRole="radio"
              accessibilityLabel={`色：${choice.label}`}
              accessibilityState={{ selected }}
              onPress={() => setColor(choice.key)}
              style={[styles.colorRing, { borderColor: selected ? theme.text : 'transparent' }]}>
              <View style={[styles.colorDot, { backgroundColor: c }]} />
            </Pressable>
          );
        })}
      </View>
      <ErrorText message={error} />
      <View style={styles.formButtons}>
        <View style={styles.flex}>
          <Button title="やめる" variant="ghost" onPress={onCancel} />
        </View>
        <View style={styles.flex}>
          <Button title="追加" icon="checkmark" loading={saving} disabled={!url.trim()} onPress={save} />
        </View>
      </View>
    </View>
  );
}

/** 色の点を押すたびに、次の色へ */
function nextColor(current: string | null): string | null {
  const keys = CalendarColorChoices.map((c) => c.key);
  const next = keys[(keys.indexOf((current ?? 'theme') as CalendarColorKey) + 1) % keys.length];
  return next === 'theme' ? null : next;
}

/** リンクのうち、どのサイトかだけを出す（リンク全体は見せない） */
function hostOf(url: string): string {
  const match = url.match(/^[a-z]+:\/\/([^/?#]+)/i);
  return match ? match[1] : '';
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Spacing.three },
  feed: { gap: Spacing.one, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three },
  feedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  feedActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dot: { width: 18, height: 18, borderRadius: Radius.round },
  form: { gap: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  colorRing: { borderRadius: Radius.round, borderWidth: 2, padding: 2 },
  colorDot: { width: 24, height: 24, borderRadius: Radius.round },
  formButtons: { flexDirection: 'row', gap: Spacing.two },
  helpToggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.one },
  help: { gap: Spacing.one },
});
