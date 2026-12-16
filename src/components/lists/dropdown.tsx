import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SCRIM } from '@/components/photo-grid';
import { AppText, Icon, type IconName } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type DropdownOption<T extends string> = { value: T; label: string; icon?: IconName; count?: number };

/** 押すと下から選択肢が出てくる「プルダウン」 */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  title,
  accessibilityLabel,
}: {
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  /** 選択肢の上に出す見出し */
  title: string;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          { backgroundColor: pressed ? theme.surfaceMuted : theme.surface, borderColor: theme.border },
        ]}>
        {current?.icon && <Icon name={current.icon} size={16} color="primary" />}
        <AppText variant="label" numberOfLines={1} style={styles.shrink}>
          {current?.label}
        </AppText>
        <Icon name="chevron-down" size={14} color="textSecondary" />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="閉じる">
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, Spacing.three) },
            ]}
            onPress={() => undefined}>
            <View style={[styles.handle, { backgroundColor: theme.border }]} />
            <AppText variant="heading" style={styles.sheetTitle}>
              {title}
            </AppText>
            <ScrollView style={styles.options}>
              {options.map((option) => {
                const selected = option.value === value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.option,
                      { backgroundColor: selected ? theme.primarySoft : pressed ? theme.surfaceMuted : 'transparent' },
                    ]}>
                    {option.icon && (
                      <Icon name={option.icon} size={18} color={selected ? 'primary' : 'textSecondary'} />
                    )}
                    <AppText color={selected ? 'primary' : 'text'} style={styles.flex}>
                      {option.label}
                    </AppText>
                    {option.count !== undefined && (
                      <AppText variant="small" color="textTertiary">
                        {option.count}
                      </AppText>
                    )}
                    {selected && <Icon name="checkmark" size={18} color="primary" />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    minHeight: 38,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexShrink: 1,
  },
  shrink: { flexShrink: 1 },
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    maxHeight: '75%',
    borderTopLeftRadius: Radius.large + 4,
    borderTopRightRadius: Radius.large + 4,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: Spacing.two },
  sheetTitle: { paddingHorizontal: Spacing.two, paddingBottom: Spacing.two },
  options: { flexGrow: 0 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    minHeight: 48,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.medium,
  },
});
