import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useFontNames, useTheme } from '@/hooks/use-theme';
import { useAppTheme } from '@/lib/theme-context';

import { AppText } from './ui';

type Props = {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
};

/** 日付を選ぶ欄（Web 用。ブラウザの日付選択を使う） */
export function DateField({ label, value, onChange }: Props) {
  const theme = useTheme();
  const fonts = useFontNames();
  const { scheme } = useAppTheme();
  return (
    <View style={styles.field}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <input
        type="date"
        aria-label={label}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
        style={{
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
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one + 2 },
});
