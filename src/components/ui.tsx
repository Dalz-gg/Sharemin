/**
 * アプリ全体で使う見た目の部品
 * 色は useTheme()、文字は Typography、余白は Spacing だけを使い、統一感を保ちます。
 */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react';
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
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Durations, enterFade, enterUp, PopIn, PressableScale, Spring } from '@/components/motion';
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
  // 画面を開いたとき、中身をふわっと出す
  const inner = (
    <Animated.View entering={enterFade()} style={[styles.screenInner, style]}>
      {children}
    </Animated.View>
  );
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
    <PressableScale
      accessibilityRole="button"
      onPress={onPress}
      disabled={isDisabled}
      dimTo={0.85}
      style={[
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: look.bg, borderColor: look.border },
        isDisabled && styles.disabled,
      ]}>
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={look.fg} />}
          <Text style={[Typography.heading, { color: look.fg }, compact && Typography.label]}>{title}</Text>
        </>
      )}
    </PressableScale>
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
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      scaleTo={0.85}
      dimTo={0.6}
      style={styles.iconButton}>
      <Icon name={name} size={size} color={color} />
    </PressableScale>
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
  // 書いている間は、枠の色をなめらかにアクセントカラーへ
  const focus = useSharedValue(0);
  const border = theme.border;
  const primary = theme.primary;
  const borderStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(focus.get(), [0, 1], [border, primary]),
  }));
  return (
    <View style={styles.field}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <AnimatedTextInput
        placeholderTextColor={theme.textTertiary}
        multiline={multiline}
        style={[
          styles.input,
          Typography.body,
          multiline && styles.inputMultiline,
          {
            color: theme.text,
            backgroundColor: theme.surface,
          },
          borderStyle,
          style,
        ]}
        onFocus={(e) => {
          focus.set(withTiming(1, { duration: Durations.fast }));
          onFocus?.(e);
        }}
        onBlur={(e) => {
          focus.set(withTiming(0, { duration: Durations.fast }));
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
    <PressableScale accessibilityRole="button" onPress={onPress} scaleTo={0.98} dimTo={0.9} style={cardStyle}>
      {children}
    </PressableScale>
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
    <PressableScale accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} scaleTo={0.94}>
      {content}
    </PressableScale>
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
  // 選んでいる項目の白い板を、横にすべらせて動かす
  const [width, setWidth] = useState(0);
  const count = Math.max(options.length, 1);
  const index = Math.max(
    options.findIndex((o) => o.value === value),
    0,
  );
  const itemWidth = width > 0 ? (width - SEGMENT_PAD * 2 - SEGMENT_GAP * (count - 1)) / count : 0;
  const position = useSharedValue(index);
  useEffect(() => {
    position.set(withSpring(index, Spring));
  }, [index, position]);
  const thumb = useAnimatedStyle(() => ({
    width: itemWidth,
    transform: [{ translateX: position.get() * (itemWidth + SEGMENT_GAP) }],
  }));

  return (
    <View
      style={[styles.segment, { backgroundColor: theme.surfaceMuted }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {itemWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.segmentThumb, styles.segmentSelected, { backgroundColor: theme.surface }, thumb]}
        />
      )}
      {options.map((option) => {
        const selected = option.value === value;
        const fg = selected ? theme.primary : theme.textSecondary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segmentItem,
              // 幅がわかるまでは、これまでどおり項目そのものに色をつける
              selected && itemWidth === 0 && [styles.segmentSelected, { backgroundColor: theme.surface }],
            ]}>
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
    <Animated.View
      entering={enterUp()}
      style={[styles.error, { backgroundColor: theme.dangerSoft }]}
      accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={16} color={theme.danger} />
      <AppText variant="small" color="danger" style={styles.flex}>
        {message}
      </AppText>
    </Animated.View>
  );
}

export function Loading() {
  const theme = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      {/* すぐ読み終わるときにちらつかないよう、少し待ってから出す */}
      <Animated.View entering={enterFade(150)}>
        <ActivityIndicator color={theme.primary} />
      </Animated.View>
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
    <Animated.View entering={enterUp()} style={styles.empty}>
      <PopIn delay={80}>
        <IconBadge name={icon} size={64} />
      </PopIn>
      <AppText variant="title" style={styles.textCenter}>
        {title}
      </AppText>
      <AppText color="textSecondary" style={styles.textCenter}>
        {message}
      </AppText>
      {action && <View style={styles.emptyAction}>{action}</View>}
    </Animated.View>
  );
}

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

const SEGMENT_PAD = 3;
const SEGMENT_GAP = 3;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  disabled: { opacity: 0.5 },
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
  segment: { flexDirection: 'row', borderRadius: Radius.medium, padding: SEGMENT_PAD, gap: SEGMENT_GAP },
  segmentThumb: {
    position: 'absolute',
    top: SEGMENT_PAD,
    bottom: SEGMENT_PAD,
    left: SEGMENT_PAD,
    borderRadius: Radius.small + 2,
  },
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
