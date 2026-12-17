import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { DateColumn } from '@/components/calendar/shared';
import { DateField } from '@/components/date-field';
import { TimeField } from '@/components/time-field';
import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorText,
  Icon,
  Tape,
  Loading,
  Screen,
  SegmentedControl,
  TextField,
  type IconName,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useUserId } from '@/lib/auth';
import { confirm, notify } from '@/lib/confirm';
import { toMessage } from '@/lib/errors';
import {
  AllDayReminders,
  combine,
  createEvent,
  deleteEvent,
  EventKinds,
  fetchEvent,
  formatDay,
  reminderLabel,
  TimedReminders,
  toDateKey,
  toTimeKey,
  updateEvent,
  type EventKind,
  type EventRepeat,
  type SpaceEvent,
} from '@/lib/events';
import type { Visibility } from '@/lib/lists';
import { requestReminderPermission, syncReminders } from '@/lib/reminders';
import { useSpace } from '@/lib/space-context';

/**
 * 予定・記念日を作る・編集する画面（eventId があれば編集）
 * 編集できない人（作った人でもオーナーでもない人）には、詳細だけを見せる
 */
export default function EventFormScreen() {
  const params = useLocalSearchParams<{ eventId?: string; date?: string; time?: string; kind?: EventKind }>();
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();

  const [event, setEvent] = useState<SpaceEvent | null>(null);
  const [loading, setLoading] = useState(Boolean(params.eventId));
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 入力中の値
  const [kind, setKind] = useState<EventKind>(params.kind === 'anniversary' ? 'anniversary' : 'event');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<string | null>(params.date ?? toDateKey(new Date()));
  // カレンダーの時間の欄から開いたときは、その時刻から 1 時間の予定にする
  const fromSlot = params.kind !== 'anniversary' && /^\d{2}:\d{2}$/.test(params.time ?? '');
  const [allDay, setAllDay] = useState(params.kind === 'anniversary');
  const [startTime, setStartTime] = useState(fromSlot ? params.time! : '10:00');
  const [endTime, setEndTime] = useState<string | null>(() => {
    if (!fromSlot) return null;
    const hour = Number(params.time!.slice(0, 2));
    return hour < 23 ? `${String(hour + 1).padStart(2, '0')}:${params.time!.slice(3)}` : null;
  });
  const [repeat, setRepeat] = useState<EventRepeat>(params.kind === 'anniversary' ? 'yearly' : 'none');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [remind, setRemind] = useState<number | null>(null);
  const [visibility, setVisibility] = useState<Visibility>('space');

  useEffect(() => {
    if (!params.eventId) return;
    fetchEvent(params.eventId)
      .then((loaded) => {
        setEvent(loaded);
        if (!loaded) return;
        const start = new Date(loaded.starts_at);
        setKind(loaded.kind);
        setTitle(loaded.title);
        setDate(toDateKey(start));
        setAllDay(loaded.all_day);
        setStartTime(toTimeKey(start));
        setEndTime(loaded.ends_at ? toTimeKey(new Date(loaded.ends_at)) : null);
        setRepeat(loaded.repeat);
        setLocation(loaded.location);
        setNote(loaded.note);
        setRemind(loaded.remind_before);
        setVisibility(loaded.visibility);
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [params.eventId]);

  const isEdit = Boolean(params.eventId);
  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const canEdit = !event || event.created_by === userId || isOwner;
  const reminderOptions = allDay ? AllDayReminders : TimedReminders;

  function changeKind(next: EventKind) {
    setKind(next);
    // 記念日は、ふつう終日で毎年くり返す
    setRepeat(next === 'anniversary' ? 'yearly' : 'none');
    if (next === 'anniversary') changeAllDay(true);
  }

  function changeAllDay(next: boolean) {
    setAllDay(next);
    // 終日と時刻つきでは通知の選び方が違うので、合わないものはなしに戻す
    const options = next ? AllDayReminders : TimedReminders;
    if (!options.some((o) => o.value === remind)) setRemind(null);
  }

  async function save() {
    setError(null);
    if (!title.trim()) return setError('タイトルを入力してください。');
    if (!date) return setError('日付を選んでください。');
    const startsAt = combine(date, allDay ? null : startTime);
    const endsAt = !allDay && endTime ? combine(date, endTime) : null;
    if (endsAt && endsAt < startsAt) return setError('終わりの時刻は、始まりより後にしてください。');

    setBusy('save');
    try {
      const values = {
        kind,
        title: title.trim(),
        note: note.trim(),
        location: location.trim(),
        starts_at: startsAt.toISOString(),
        ends_at: endsAt ? endsAt.toISOString() : null,
        all_day: allDay,
        repeat,
        remind_before: remind,
        visibility,
      };
      if (event) await updateEvent(event.id, values);
      else await createEvent(spaceId, userId, values);

      // リマインダーを新しく付けたときだけ、通知の許可をたずねる
      if (remind !== null && remind !== event?.remind_before && Platform.OS !== 'web') {
        const granted = await requestReminderPermission();
        if (!granted) {
          notify(
            '通知がオフになっています',
            '端末の設定アプリで通知を許可すると、この端末にリマインダーが届きます。予定は保存しました。',
          );
        }
      }
      syncReminders();
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  async function remove() {
    if (!event) return;
    const ok = await confirm(`${EventKinds[event.kind].label}を削除`, `「${event.title}」を削除しますか？`, '削除する');
    if (!ok) return;
    setBusy('delete');
    try {
      await deleteEvent(event.id);
      syncReminders();
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  if (loading) return <Loading />;
  if (isEdit && !event) {
    return (
      <Screen>
        <ErrorText message={error} />
        <EmptyState icon="search-outline" title="予定が見つかりません" message="削除された可能性があります。" />
      </Screen>
    );
  }

  // 編集できない人には、詳細だけを見せる
  if (event && !canEdit) {
    return (
      <Screen>
        <Stack.Screen options={{ title: `${EventKinds[event.kind].label}の詳細` }} />
        <EventDetail event={event} createdBy={memberName(event.created_by)} />
        <AppText variant="small" color="textTertiary">
          変更や削除ができるのは、作った人とスペースのオーナーだけです。
        </AppText>
      </Screen>
    );
  }

  const screenTitle = isEdit ? `${EventKinds[kind].label}を編集` : `${EventKinds[kind].label}を追加`;

  return (
    <Screen>
      <Stack.Screen options={{ title: screenTitle }} />

      <SegmentedControl<EventKind>
        value={kind}
        onChange={changeKind}
        options={(['event', 'anniversary'] as const).map((value) => ({
          value,
          label: EventKinds[value].label,
          icon: EventKinds[value].icon,
        }))}
      />

      <TextField
        label="タイトル"
        value={title}
        onChangeText={setTitle}
        placeholder={EventKinds[kind].placeholder}
        maxLength={60}
        autoFocus={!isEdit}
      />

      <DateField label={kind === 'anniversary' ? '日付（最初の年）' : '日付'} value={date} onChange={setDate} />

      <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          時刻
        </AppText>
        <SegmentedControl<'allDay' | 'timed'>
          value={allDay ? 'allDay' : 'timed'}
          onChange={(value) => changeAllDay(value === 'allDay')}
          options={[
            { value: 'allDay', label: '終日', icon: 'sunny-outline' },
            { value: 'timed', label: '時刻を指定', icon: 'time-outline' },
          ]}
        />
      </View>
      {!allDay && (
        <View style={styles.timeRow}>
          <View style={styles.flex}>
            <TimeField label="開始" value={startTime} onChange={setStartTime} />
          </View>
          <View style={styles.flex}>
            <TimeField
              label="終了（なくてもOK）"
              value={endTime}
              onChange={setEndTime}
              onClear={() => setEndTime(null)}
              placeholder="なし"
            />
          </View>
        </View>
      )}

      <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          くり返し
        </AppText>
        <View style={styles.chips}>
          <Chip label="くり返さない" selected={repeat === 'none'} onPress={() => setRepeat('none')} />
          <Chip icon="repeat-outline" label="毎年" selected={repeat === 'yearly'} onPress={() => setRepeat('yearly')} />
        </View>
      </View>

      <TextField
        label="場所"
        value={location}
        onChangeText={setLocation}
        placeholder="例：駅前の映画館"
        maxLength={100}
      />
      <TextField label="メモ" value={note} onChangeText={setNote} multiline maxLength={1000} />

      <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          リマインダー
        </AppText>
        <View style={styles.chips}>
          {reminderOptions.map((option) => (
            <Chip
              key={String(option.value)}
              icon={option.value === null ? 'notifications-off-outline' : 'notifications-outline'}
              label={option.label}
              selected={remind === option.value}
              onPress={() => setRemind(option.value)}
            />
          ))}
        </View>
        {remind !== null && (
          <AppText variant="small" color="textTertiary">
            {Platform.OS === 'web'
              ? '通知はスマホのアプリに届きます（Web では届きません）。'
              : '通知を許可した端末に届きます。保存するときに許可をおたずねします。'}
          </AppText>
        )}
      </View>

      <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          公開範囲
        </AppText>
        <SegmentedControl<Visibility>
          value={visibility}
          onChange={setVisibility}
          options={[
            { value: 'space', label: 'メンバー全員', icon: 'people-outline' },
            { value: 'private', label: '自分だけ', icon: 'lock-closed-outline' },
          ]}
        />
      </View>

      <ErrorText message={error} />
      <Button title={isEdit ? '保存する' : '追加する'} onPress={save} loading={busy === 'save'} />
      {event && (
        <Button title="削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
      )}
      {event && (
        <AppText variant="small" color="textTertiary" style={styles.center}>
          {memberName(event.created_by)}が追加
        </AppText>
      )}
    </Screen>
  );
}

/** 編集できない人向けの、予定の詳細 */
function EventDetail({ event, createdBy }: { event: SpaceEvent; createdBy: string }) {
  const start = new Date(event.starts_at);
  const time = event.all_day
    ? '終日'
    : `${toTimeKey(start)}${event.ends_at ? `〜${toTimeKey(new Date(event.ends_at))}` : ''}`;
  return (
    <Card style={styles.detail}>
      <Tape />
      <View style={styles.detailHead}>
        {/* 大きな日付と曜日（紙と墨のデザイン） */}
        <DateColumn date={start} />
        <View style={styles.flex}>
          <AppText variant="meta" color="textSecondary">
            {EventKinds[event.kind].label}
          </AppText>
          <AppText variant="title">{event.title}</AppText>
        </View>
      </View>
      <DetailLine
        icon="calendar-outline"
        text={`${event.repeat === 'yearly' ? `毎年 ${start.getMonth() + 1}/${start.getDate()}（${start.getFullYear()}年から）` : formatDay(start)}・${time}`}
      />
      {event.location !== '' && <DetailLine icon="location-outline" text={event.location} />}
      {event.note !== '' && <DetailLine icon="document-text-outline" text={event.note} />}
      <DetailLine icon="notifications-outline" text={`リマインダー：${reminderLabel(event)}`} />
      {event.visibility === 'private' && <DetailLine icon="lock-closed-outline" text="自分だけ" />}
      <DetailLine icon="person-outline" text={`${createdBy}が追加`} />
    </Card>
  );
}

function DetailLine({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.detailLine}>
      <Icon name={icon} size={16} color="textTertiary" />
      <AppText color="textSecondary" style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: Spacing.one + 2 },
  timeRow: { flexDirection: 'row', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  center: { textAlign: 'center' },
  detail: { gap: Spacing.two + 2 },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginBottom: Spacing.one },
  detailLine: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
});
