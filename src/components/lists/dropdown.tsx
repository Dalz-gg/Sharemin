import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/motion';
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
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        onPress={() => setOpen(true)}
        style={[styles.trigger, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {current?.icon && <Icon name={current.icon} size={16} color="primary" />}
        <AppText variant="label" numberOfLines={1} style={styles.shrink}>
          {current?.label}
        </AppText>
        <Icon name="chevron-down" size={14} color="textSecondary" />
      </PressableScale>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="閉じる">
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, Spacing.three) },
            ]}
            onPress={() => undefined}>
            <View style={[styles.handle, { backgroundColor: theme.border }]} />
            <AppText variant="title" style={styles.sheetTitle}>
              {title}
            </AppText>
            <ScrollView style={styles.options}>
              {options.map((option) => {
                const selected = option.value === value;
                return (
                  <PressableScale
                    key={option.value}
                    scaleTo={0.98}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    style={[styles.option, { backgroundColor: selected ? theme.primarySoft : 'transparent' }]}>
                    {option.icon && (
                      <Icon name={option.icon} size={18} color={selected ? 'primary' : 'textSecondary'} />
                    )}
                    <AppText variant={selected ? 'label' : 'body'} color={selected ? 'primary' : 'text'} style={styles.flex}>
                      {option.label}
                    </AppText>
                    {option.count !== undefined && (
                      <AppText variant="meta" color="textSecondary">
                        {option.count}
                      </AppText>
                    )}
                    {selected && <Icon name="checkmark" size={18} color="primary" />}
                  </PressableScale>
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
    borderRadius: Radius.medium,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    minHeight: 38,
    paddingHorizontal: Spacing.three - 4,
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
    borderTopLeftRadius: Radius.large,
    borderTopRightRadius: Radius.large,
    borderCurve: 'continuous',
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: Radius.round, marginBottom: Spacing.three },
  sheetTitle: { paddingHorizontal: Spacing.two, marginBottom: Spacing.two },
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
