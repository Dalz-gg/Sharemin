import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { FeedCalendarCard } from '@/components/calendar/feed-calendar-card';
import { Tint, useEntryInk, useWeekendColors } from '@/components/calendar/shared';
import {
  AppText,
  Button,
  Card,
  Chip,
  ErrorText,
  Icon,
  Screen,
  SectionTitle,
  SegmentedControl,
  type IconName,
} from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import {
  CalendarColorChoices,
  type CalendarColorKey,
  type CalendarTextSize,
  type CalendarView,
  type DaysCount,
  type HourHeight,
  resetCalendarSettings,
  resolveCalendarColor,
  TextScale,
  updateCalendarSettings,
  useCalendarSettings,
} from '@/lib/calendar-settings';
import { confirm } from '@/lib/confirm';
import {
  type DeviceCalendarInfo,
  deviceCalendarSupport,
  hasDeviceCalendarPermission,
  listDeviceCalendars,
  requestDeviceCalendarPermission,
} from '@/lib/device-calendar';
import { toMessage } from '@/lib/errors';

/** カレンダーの設定（この端末だけに保存。スペースの友達には影響しません） */
export default function CalendarSettingsScreen() {
  const settings = useCalendarSettings();
  const theme = useTheme();
  const weekend = useWeekendColors();
  const fonts = useFontNames();
  const ink = useEntryInk();
  const scale = TextScale[settings.textSize];

  return (
    <Screen>
      <AppText variant="small" color="textSecondary">
        ここで変えた設定は、この端末のカレンダーの見た目だけに使われます。
      </AppText>

      {/* 表示 */}
      <Card style={styles.card}>
        <SectionTitle icon="grid-outline" title="表示" />
        <Field label="開いたときの表示">
          <SegmentedControl<CalendarView>
            options={[
              { value: 'year', label: '年' },
              { value: 'month', label: '月' },
              { value: 'days', label: '日ごと' },
            ]}
            value={settings.view}
            onChange={(view) => updateCalendarSettings({ view })}
          />
        </Field>
        <Field label="日ごとの表示で並べる日数">
          <SegmentedControl
            options={[
              { value: '1', label: '1日' },
              { value: '2', label: '2日' },
              { value: '3', label: '3日' },
              { value: '7', label: '週' },
            ]}
            value={String(settings.daysCount)}
            onChange={(v) => updateCalendarSettings({ daysCount: Number(v) as DaysCount })}
          />
        </Field>
        <Field label="週の始まり">
          <SegmentedControl
            options={[
              { value: '1', label: '月曜日' },
              { value: '0', label: '日曜日' },
            ]}
            value={String(settings.weekStart)}
            onChange={(v) => updateCalendarSettings({ weekStart: v === '1' ? 1 : 0 })}
          />
        </Field>
        <Field label="月の表示で日付を押したとき">
          <SegmentedControl
            options={[
              { value: 'day', label: 'その日を開く' },
              { value: 'list', label: '下に一覧を出す' },
            ]}
            value={settings.monthList ? 'list' : 'day'}
            onChange={(v) => updateCalendarSettings({ monthList: v === 'list' })}
          />
        </Field>
      </Card>

      {/* 表示するもの */}
      <Card style={styles.card}>
        <SectionTitle icon="eye-outline" title="表示するもの" />
        <ToggleRow
          icon="color-palette-outline"
          title="土曜を青、日曜を赤にする"
          value={settings.colorWeekends}
          onChange={(colorWeekends) => updateCalendarSettings({ colorWeekends })}
        />
        <ToggleRow
          icon="flag-outline"
          title="祝日を表示"
          hint="祝日は赤い数字になり、名前が出ます"
          value={settings.showHolidays}
          onChange={(showHolidays) => updateCalendarSettings({ showHolidays })}
        />
        <ToggleRow
          icon="heart-outline"
          title="記念日を表示"
          value={settings.showAnniversaries}
          onChange={(showAnniversaries) => updateCalendarSettings({ showAnniversaries })}
        />
        <ToggleRow
          icon="sparkles-outline"
          title="やりたいことの期限を表示"
          value={settings.showWishes}
          onChange={(showWishes) => updateCalendarSettings({ showWishes })}
        />
        {settings.showWishes && (
          <ToggleRow
            icon="checkmark-done-outline"
            title="完了したやりたいことも表示"
            value={settings.showDone}
            onChange={(showDone) => updateCalendarSettings({ showDone })}
          />
        )}
      </Card>

      {/* 色 */}
      <Card style={styles.card}>
        <SectionTitle icon="color-fill-outline" title="色" />
        <ColorField
          label="予定"
          value={settings.eventColor}
          onChange={(eventColor) => updateCalendarSettings({ eventColor })}
        />
        <ColorField
          label="記念日"
          value={settings.anniversaryColor}
          onChange={(anniversaryColor) => updateCalendarSettings({ anniversaryColor })}
        />
        <ColorField
          label="やりたいこと"
          value={settings.wishColor}
          onChange={(wishColor) => updateCalendarSettings({ wishColor })}
        />
        <AppText variant="small" color="textTertiary">
          端末のカレンダーの予定は、端末で決めた色で表示します。
        </AppText>
      </Card>

      {/* 文字の大きさ */}
      <Card style={styles.card}>
        <SectionTitle icon="text-outline" title="文字の大きさ" />
        <SegmentedControl<CalendarTextSize>
          options={[
            { value: 'small', label: '小' },
            { value: 'medium', label: '中' },
            { value: 'large', label: '大' },
            { value: 'xlarge', label: '特大' },
          ]}
          value={settings.textSize}
          onChange={(textSize) => updateCalendarSettings({ textSize })}
        />
        {/* 見本 */}
        <View style={[styles.preview, { borderColor: theme.border }]}>
          {[
            { day: 13, color: settings.colorWeekends ? weekend.saturday : theme.text, key: settings.eventColor, title: '映画' },
            { day: 14, color: settings.colorWeekends ? weekend.sunday : theme.text, key: settings.anniversaryColor, title: '誕生日' },
            { day: 15, color: theme.text, key: settings.wishColor, title: 'キャンプ' },
          ].map((sample) => {
            const color = resolveCalendarColor(sample.key as CalendarColorKey, theme.primary);
            return (
              <View key={sample.day} style={[styles.previewCell, { borderColor: theme.border }]}>
                <AppText
                  style={{ fontFamily: fonts.display, color: sample.color, fontSize: 19 * scale, lineHeight: 24 * scale }}>
                  {sample.day}
                </AppText>
                <View style={[styles.previewChip, { borderColor: color, backgroundColor: theme.surface }]}>
                  <Tint color={color} opacity={0.22} />
                  <AppText
                    numberOfLines={1}
                    style={{ fontFamily: fonts.bold, fontSize: 11 * scale, lineHeight: 15 * scale, color: ink(color) }}>
                    {sample.title}
                  </AppText>
                </View>
              </View>
            );
          })}
        </View>
      </Card>

      {/* 日ごとの表示 */}
      <Card style={styles.card}>
        <SectionTitle icon="time-outline" title="日ごとの表示" />
        <Field label="最初に見せる時刻">
          <View style={styles.chips}>
            {[0, 6, 7, 8, 9, 10, 12].map((hour) => (
              <Chip
                key={hour}
                label={`${hour}時`}
                selected={settings.dayStartHour === hour}
                onPress={() => updateCalendarSettings({ dayStartHour: hour })}
              />
            ))}
          </View>
        </Field>
        <Field label="1時間の高さ">
          <SegmentedControl<HourHeight>
            options={[
              { value: 'compact', label: 'せまい' },
              { value: 'normal', label: 'ふつう' },
              { value: 'roomy', label: 'ひろい' },
            ]}
            value={settings.hourHeight}
            onChange={(hourHeight) => updateCalendarSettings({ hourHeight })}
          />
        </Field>
      </Card>

      <FeedCalendarCard />

      <DeviceCalendarCard />

      <Button
        title="カレンダーの設定を初期に戻す"
        icon="refresh-outline"
        variant="ghost"
        onPress={async () => {
          const ok = await confirm('初期設定に戻す', 'カレンダーの表示の設定を、最初の状態に戻しますか？', '戻す');
          if (ok) resetCalendarSettings();
        }}
      />
    </Screen>
  );
}

/** 端末のカレンダー（iPhone なら iCloud など）を読み込む設定 */
function DeviceCalendarCard() {
  const settings = useCalendarSettings();
  const theme = useTheme();
  const support = deviceCalendarSupport();
  const [granted, setGranted] = useState<boolean | null>(null);
  const [calendars, setCalendars] = useState<DeviceCalendarInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const deviceName = Platform.OS === 'ios' ? 'iPhone' : 'スマホ';

  const loadCalendars = useCallback(async () => {
    try {
      setError(null);
      setCalendars(await listDeviceCalendars());
    } catch (e) {
      setError(toMessage(e));
    }
  }, []);

  useEffect(() => {
    if (support !== 'ok') return;
    hasDeviceCalendarPermission().then((ok) => {
      setGranted(ok);
      if (ok) loadCalendars();
    });
  }, [support, loadCalendars]);

  async function turnOn(next: boolean) {
    if (!next) return updateCalendarSettings({ showDeviceEvents: false });
    const ok = granted || (await requestDeviceCalendarPermission());
    setGranted(ok);
    if (ok) {
      updateCalendarSettings({ showDeviceEvents: true });
      loadCalendars();
    }
  }

  function toggleCalendar(id: string) {
    const all = calendars?.map((c) => c.id) ?? [];
    const current = settings.deviceCalendarIds ?? all;
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    // すべて選んでいるときは null（あとで増えたカレンダーも出す）
    updateCalendarSettings({ deviceCalendarIds: all.every((x) => next.includes(x)) ? null : next });
  }

  return (
    <Card style={styles.card}>
      <SectionTitle icon="phone-portrait-outline" title={`${deviceName}のカレンダー`} />

      {support === 'web' && (
        <AppText variant="small" color="textSecondary">
          スマホのアプリで使える機能です。Web 版では、上の「照会カレンダー」を使ってください。
        </AppText>
      )}

      {support === 'expo-go' && (
        <AppText variant="small" color="textSecondary">
          {`${deviceName}のカレンダー（iCloud など）を読み込むには、Sharemin 専用のアプリ（開発ビルド）が必要です。Expo Go では使えません。`}
        </AppText>
      )}

      {support === 'ok' && (
        <>
          <ToggleRow
            icon="cloud-outline"
            title={`${deviceName}のカレンダーを表示`}
            hint="iCloud・Google など、端末に登録してあるカレンダーの予定を読み込みます（読むだけで、変更はしません）。自分の画面にだけ出て、友達には見えません。"
            value={settings.showDeviceEvents && granted === true}
            onChange={turnOn}
          />
          {granted === false && (
            <View style={styles.denied}>
              <AppText variant="small" color="textSecondary">
                カレンダーへのアクセスが許可されていません。設定アプリで「Sharemin」→「カレンダー」を「フルアクセス」にしてください。
              </AppText>
              <Button title="設定アプリを開く" variant="secondary" compact onPress={() => Linking.openSettings()} />
            </View>
          )}
          <ErrorText message={error} />
          {settings.showDeviceEvents && granted && calendars && (
            <View style={styles.calendarList}>
              <AppText variant="label" color="textSecondary">
                表示するカレンダー
              </AppText>
              {calendars.length === 0 && (
                <AppText variant="small" color="textTertiary">
                  カレンダーが見つかりませんでした。
                </AppText>
              )}
              {calendars.map((c) => {
                const on = settings.deviceCalendarIds === null || settings.deviceCalendarIds.includes(c.id);
                return (
                  <Pressable
                    key={c.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    onPress={() => toggleCalendar(c.id)}
                    style={({ pressed }) => [styles.calendarRow, pressed && { backgroundColor: theme.surfaceMuted }]}>
                    <View style={[styles.swatchSmall, { backgroundColor: c.color ?? theme.primary }]} />
                    <View style={styles.flex}>
                      <AppText numberOfLines={1}>{c.title}</AppText>
                      {c.sourceName ? (
                        <AppText variant="small" color="textTertiary" numberOfLines={1}>
                          {c.sourceName}
                        </AppText>
                      ) : null}
                    </View>
                    <Icon
                      name={on ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={on ? 'primary' : 'textTertiary'}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      {children}
    </View>
  );
}

function ToggleRow({
  icon,
  title,
  hint,
  value,
  onChange,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.toggleRow}>
      <Icon name={icon} size={20} color="textSecondary" />
      <View style={styles.flex}>
        <AppText>{title}</AppText>
        {hint && (
          <AppText variant="small" color="textTertiary">
            {hint}
          </AppText>
        )}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.border, true: theme.primary }}
        thumbColor={theme.surface}
        // Web 版のつまみの色（スマホでは使われない）
        {...({ activeThumbColor: theme.surface } as object)}
        ios_backgroundColor={theme.border}
      />
    </View>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CalendarColorKey;
  onChange: (value: CalendarColorKey) => void;
}) {
  const theme = useTheme();
  return (
    <Field label={label}>
      <View style={styles.swatches}>
        {CalendarColorChoices.map((choice) => {
          const color = resolveCalendarColor(choice.key, theme.primary);
          const selected = choice.key === value;
          return (
            <Pressable
              key={choice.key}
              accessibilityRole="radio"
              accessibilityLabel={`${label}の色：${choice.label}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(choice.key)}
              style={[styles.swatchRing, { borderColor: selected ? theme.text : 'transparent' }]}>
              <View style={[styles.swatch, { backgroundColor: color }]}>
                {selected && <Icon name="checkmark" size={16} color="onPrimary" />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Spacing.three },
  field: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatchRing: { borderRadius: Radius.round, borderWidth: 2, padding: 2 },
  swatch: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  swatchSmall: { width: 14, height: 14 },
  preview: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  previewCell: { flex: 1, alignItems: 'center', gap: 2, padding: Spacing.two, borderLeftWidth: StyleSheet.hairlineWidth },
  previewChip: { borderRadius: Radius.small, alignSelf: 'stretch', borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 3, overflow: 'hidden' },
  denied: { gap: Spacing.two },
  calendarList: { gap: Spacing.one },
  calendarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
  },
});
