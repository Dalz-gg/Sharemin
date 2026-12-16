/**
 * アプリ全体で使う見た目の部品
 * 色は useTheme()、文字は Typography、余白は Spacing だけを使い、統一感を保ちます。
 */
import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';

import {
  FontFamily,
  MaxContentWidth,
  Radius,
  Spacing,
  spaceIconName,
  Typography,
  type Palette,
  type TypographyVariant,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
type PaletteColor = keyof Palette;

// ---------------------------------------------------------------------
// 文字
// ---------------------------------------------------------------------
type AppTextProps = TextProps & { variant?: TypographyVariant; color?: PaletteColor };

export function AppText({ variant = 'body', color = 'text', style, ...rest }: AppTextProps) {
  const theme = useTheme();
  return <Text style={[Typography[variant], { color: theme[color] }, style]} {...rest} />;
}

// ---------------------------------------------------------------------
// アイコン
// ---------------------------------------------------------------------
export function Icon({ name, size = 20, color = 'text' }: { name: IconName; size?: number; color?: PaletteColor }) {
  const theme = useTheme();
  return <Ionicons name={name} size={size} color={theme[color]} />;
}

/** うすい色の丸の中にアイコンを置く */
export function IconBadge({
  name,
  size = 44,
  tint,
}: {
  name: IconName;
  size?: number;
  /** 指定しないときはテーマのアクセントカラー */
  tint?: string;
}) {
  const theme = useTheme();
  const color = tint ?? theme.primary;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: tint ? `${tint}22` : theme.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={name} size={size * 0.5} color={color} />
    </View>
  );
}

/** スペースのアイコン */
export function SpaceBadge({ icon, color, size = 44 }: { icon: string; color: string; size?: number }) {
  return <IconBadge name={spaceIconName(icon)} tint={color} size={size} />;
}

// ---------------------------------------------------------------------
// 画面の外枠（スクロールでき、幅が広い画面では中央に寄せる）
// ---------------------------------------------------------------------
export function Screen({
  children,
  scroll = true,
  style,
  footer,
}: PropsWithChildren<{ scroll?: boolean; style?: StyleProp<ViewStyle>; footer?: ReactNode }>) {
  const theme = useTheme();
  const inner = <View style={[styles.screenInner, style]}>{children}</View>;
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {footer}
    </View>
  );
}

// ---------------------------------------------------------------------
// ボタン
// ---------------------------------------------------------------------
type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
};

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, compact }: ButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;
  const look = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary },
    secondary: { bg: theme.primarySoft, fg: theme.primary, border: theme.primarySoft },
    ghost: { bg: 'transparent', fg: theme.text, border: theme.border },
    danger: { bg: 'transparent', fg: theme.danger, border: theme.danger },
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: look.bg,
          borderColor: look.border,
          opacity: isDisabled ? 0.5 : pressed ? 0.75 : 1,
        },
      ]}>
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={look.fg} />}
          <Text style={[Typography.heading, { color: look.fg }, compact && Typography.label]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

/** ヘッダーなどに置く、アイコンだけのボタン */
export function IconButton({
  name,
  label,
  onPress,
  color = 'text',
  size = 22,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  color?: PaletteColor;
  size?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}>
      <Icon name={name} size={size} color={color} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// 入力欄
// ---------------------------------------------------------------------
export function TextField({
  label,
  hint,
  style,
  multiline,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & { label: string; hint?: string }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <TextInput
        placeholderTextColor={theme.textTertiary}
        multiline={multiline}
        style={[
          styles.input,
          Typography.body,
          multiline && styles.inputMultiline,
          {
            color: theme.text,
            backgroundColor: theme.surface,
            borderColor: focused ? theme.primary : theme.border,
          },
          style,
        ]}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
      {hint && (
        <AppText variant="small" color="textTertiary">
          {hint}
        </AppText>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------
// カード
// ---------------------------------------------------------------------
export function Card({
  children,
  onPress,
  style,
}: PropsWithChildren<{ onPress?: () => void; style?: StyleProp<ViewStyle> }>) {
  const theme = useTheme();
  const cardStyle = [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, style];
  if (!onPress) return <View style={cardStyle}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [cardStyle, pressed && { backgroundColor: theme.surfaceMuted }]}>
      {children}
    </Pressable>
  );
}

/** カードの中の見出し */
export function SectionTitle({ icon, title, right }: { icon?: IconName; title: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      {icon && <Icon name={icon} size={18} color="primary" />}
      <AppText variant="heading" style={styles.flex}>
        {title}
      </AppText>
      {right}
    </View>
  );
}

// ---------------------------------------------------------------------
// チップ・切り替え
// ---------------------------------------------------------------------
export function Chip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon?: IconName;
  selected?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const fg = selected ? theme.primary : theme.textSecondary;
  const content = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: selected ? theme.primarySoft : theme.surfaceMuted,
          borderColor: selected ? theme.primary : 'transparent',
        },
      ]}>
      {icon && <Ionicons name={icon} size={13} color={fg} />}
      <Text style={[Typography.small, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}>
      {content}
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: theme.surfaceMuted }]}>
      {options.map((option) => {
        const selected = option.value === value;
        const fg = selected ? theme.primary : theme.textSecondary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segmentItem, selected && [styles.segmentSelected, { backgroundColor: theme.surface }]]}>
            {option.icon && <Ionicons name={option.icon} size={16} color={fg} />}
            <Text style={[Typography.label, { color: fg }]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------
// エラー表示・読み込み中・空っぽの表示
// ---------------------------------------------------------------------
export function ErrorText({ message }: { message: string | null }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.error, { backgroundColor: theme.dangerSoft }]} accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={16} color={theme.danger} />
      <AppText variant="small" color="danger" style={styles.flex}>
        {message}
      </AppText>
    </View>
  );
}

export function Loading() {
  const theme = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <ActivityIndicator color={theme.primary} />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <IconBadge name={icon} size={64} />
      <AppText variant="title" style={styles.textCenter}>
        {title}
      </AppText>
      <AppText color="textSecondary" style={styles.textCenter}>
        {message}
      </AppText>
      {action && <View style={styles.emptyAction}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  screenInner: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  button: {
    minHeight: 50,
    borderRadius: Radius.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  buttonCompact: { minHeight: 38, paddingHorizontal: Spacing.three },
  iconButton: { padding: Spacing.two },
  field: { gap: Spacing.one + 2 },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    fontFamily: FontFamily.regular,
    // Web で出る黒い枠線を消す（代わりに枠の色でフォーカスを示す）
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  inputMultiline: { minHeight: 110, textAlignVertical: 'top' },
  card: {
    borderWidth: 1,
    borderRadius: Radius.large,
    padding: Spacing.three,
  },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    borderWidth: 1,
    maxWidth: 220,
  },
  segment: { flexDirection: 'row', borderRadius: Radius.medium, padding: 3, gap: 3 },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    borderRadius: Radius.small + 2,
    paddingHorizontal: Spacing.one,
  },
  segmentSelected: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  error: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'flex-start',
    padding: Spacing.two + 2,
    borderRadius: Radius.medium,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.four,
  },
  emptyAction: { marginTop: Spacing.three, alignSelf: 'stretch' },
  textCenter: { textAlign: 'center' },
});
