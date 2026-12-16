import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { TimeField } from '@/components/time-field';
import { AppText, Chip, SegmentedControl } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { adjustReminder, reminderOptions, toDateKey } from '@/lib/lists';

export type Due = {
  date: string | null;
  /** 'HH:MM' */
  time: string | null;
  someday: boolean;
  remindBefore: number | null;
};

type Mode = 'none' | 'date' | 'someday';

/** 期限（日付・時刻・「いつか」）と通知を決める欄 */
export function DueEditor({
  value,
  onChange,
  allowSomeday = false,
  remindHint,
}: {
  value: Due;
  onChange: (value: Due) => void;
  /** 「いつか」を選べるようにする（やりたいこと用） */
  allowSomeday?: boolean;
  /** 通知の説明 */
  remindHint?: string;
}) {
  const mode: Mode = value.someday ? 'someday' : value.date ? 'date' : 'none';

  function changeMode(next: Mode) {
    if (next === 'date') {
      onChange({ ...value, someday: false, date: value.date ?? toDateKey(new Date()) });
    } else {
      onChange({ date: null, time: null, someday: next === 'someday', remindBefore: null });
    }
  }

  const options: { value: Mode; label: string; icon: 'remove-outline' | 'calendar-outline' | 'infinite-outline' }[] = [
    { value: 'none', label: 'なし', icon: 'remove-outline' },
    { value: 'date', label: '日付を決める', icon: 'calendar-outline' },
  ];
  if (allowSomeday) options.push({ value: 'someday', label: 'いつか', icon: 'infinite-outline' });

  return (
    <View style={styles.wrap}>
      <AppText variant="label" color="textSecondary">
        期限
      </AppText>
      <SegmentedControl<Mode> value={mode} onChange={changeMode} options={options} />

      {mode === 'someday' && (
        <AppText variant="small" color="textTertiary">
          日にちは決めずに「いつかやりたい」として残します。
        </AppText>
      )}

      {mode === 'date' && (
        <>
          <DateField
            label="日付"
            value={value.date}
            onChange={(date) =>
              onChange(date ? { ...value, date } : { ...value, date: null, time: null, remindBefore: null })
            }
          />
          <TimeField
            label="時刻（なくても大丈夫）"
            value={value.time}
            placeholder="時刻を選ぶ"
            onChange={(time) =>
              onChange({ ...value, time, remindBefore: adjustReminder(value.remindBefore, true) })
            }
            onClear={() =>
              onChange({ ...value, time: null, remindBefore: adjustReminder(value.remindBefore, false) })
            }
          />
          <View style={styles.field}>
            <AppText variant="label" color="textSecondary">
              通知
            </AppText>
            <View style={styles.chips}>
              {reminderOptions(Boolean(value.time)).map((option) => (
                <Chip
                  key={String(option.value)}
                  icon={option.value === null ? 'notifications-off-outline' : 'notifications-outline'}
                  label={option.label}
                  selected={value.remindBefore === option.value}
                  onPress={() => onChange({ ...value, remindBefore: option.value })}
                />
              ))}
            </View>
            {remindHint && (
              <AppText variant="small" color="textTertiary">
                {remindHint}
              </AppText>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two + 2 },
  field: { gap: Spacing.one + 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
