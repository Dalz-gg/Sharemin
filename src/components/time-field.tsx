import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAppTheme } from '@/lib/theme-context';

import { AppText, Icon } from './ui';

type Props = {
  label: string;
  /** 'HH:MM' または null（未設定） */
  value: string | null;
  onChange: (value: string) => void;
  /** 渡すと、時刻を消すボタンが出る */
  onClear?: () => void;
  placeholder?: string;
};

function toKey(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function fromKey(key: string | null) {
  const date = new Date();
  const [h, m] = (key ?? '12:00').split(':').map(Number);
  date.setHours(h, m, 0, 0);
  return date;
}

/** 時刻を選ぶ欄（iPhone・Android 用。Web 用は time-field.web.tsx） */
export function TimeField({ label, value, onChange, onClear, placeholder = '時刻を選ぶ' }: Props) {
  const theme = useTheme();
  const { scheme } = useAppTheme();
  const [open, setOpen] = useState(false);

  function press() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: fromKey(value),
        mode: 'time',
        is24Hour: true,
        minuteInterval: 5,
        onValueChange: (_event, date) => onChange(toKey(date)),
      });
    } else {
      setOpen((current) => !current);
    }
  }

  return (
    <View style={styles.field}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={press}
          style={[styles.box, { backgroundColor: theme.surface, borderColor: open ? theme.primary : theme.border }]}>
          <Icon name="time-outline" size={18} color={value ? 'primary' : 'textTertiary'} />
          <AppText color={value ? 'text' : 'textTertiary'}>{value ?? placeholder}</AppText>
        </Pressable>
        {value && onClear && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}を消す`}
            onPress={() => {
              onClear();
              setOpen(false);
            }}
            hitSlop={8}>
            <Icon name="close-circle" size={22} color="textTertiary" />
          </Pressable>
        )}
      </View>
      {open && Platform.OS === 'ios' && (
        <DateTimePicker
          value={fromKey(value)}
          mode="time"
          display="spinner"
          locale="ja-JP"
          minuteInterval={5}
          textColor={theme.text}
          themeVariant={scheme}
          onValueChange={(_event, date) => onChange(toKey(date))}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one + 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  box: {
    flex: 1,
    minHeight: 50,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
