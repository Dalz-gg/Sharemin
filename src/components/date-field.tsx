import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/lists';
import { useAppTheme } from '@/lib/theme-context';

import { AppText, Icon } from './ui';

type Props = {
  label: string;
  /** 'YYYY-MM-DD' または null（未設定） */
  value: string | null;
  onChange: (value: string | null) => void;
};

function toKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function fromKey(key: string | null) {
  if (!key) return new Date();
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 日付を選ぶ欄（iPhone・Android 用。Web 用は date-field.web.tsx） */
export function DateField({ label, value, onChange }: Props) {
  const theme = useTheme();
  const { scheme } = useAppTheme();
  const [open, setOpen] = useState(false);

  function press() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: fromKey(value),
        mode: 'date',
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
          onPress={press}
          style={[styles.box, { backgroundColor: theme.surface, borderColor: open ? theme.primary : theme.border }]}>
          <Icon name="calendar-outline" size={18} color={value ? 'primary' : 'textTertiary'} />
          <AppText color={value ? 'text' : 'textTertiary'}>{value ? formatDate(value) : '日付を選ぶ'}</AppText>
        </Pressable>
        {value && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="日付を消す"
            onPress={() => {
              onChange(null);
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
          mode="date"
          display="inline"
          locale="ja-JP"
          accentColor={theme.primary}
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
