import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { useAppTheme } from '@/lib/theme-context';

import { AppText, Icon } from './ui';

type Props = {
  label: string;
  value: string | null;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
};

/** 時刻を選ぶ欄（Web 用。ブラウザの時刻入力を使う） */
export function TimeField({ label, value, onChange, onClear }: Props) {
  const theme = useTheme();
  const fonts = useFontNames();
  const { scheme } = useAppTheme();
  return (
    <View style={styles.field}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <View style={styles.row}>
        <input
          type="time"
          step={300}
          aria-label={label}
          value={value ?? ''}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
            else onClear?.();
          }}
          style={{
            flex: 1,
            minHeight: 50,
            boxSizing: 'border-box',
            border: `1px solid ${theme.border}`,
            borderRadius: Radius.medium,
            padding: `0 ${Spacing.three}px`,
            backgroundColor: theme.surface,
            color: theme.text,
            fontFamily: fonts.regular,
            fontSize: 15,
            colorScheme: scheme,
          }}
        />
        {value && onClear && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${label}を消す`} onPress={onClear} hitSlop={8}>
            <Icon name="close-circle" size={22} color="textTertiary" />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one + 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
