/**
 * アプリ全体で使う見た目の部品（デザインの方針「紙と墨」）
 * ・背景はテーマの一色。カードは細い枠とやわらかい影
 * ・角の丸みは機能に合わせて Radius から選ぶ（何でも丸くはしない。ハンコやテープは角のまま）
 * ・見出しは見出し用の書体、日付や番号は meta（等幅の英数字）
 * 色は useTheme()、文字は useTypography()、余白は Spacing だけを使い、統一感を保ちます。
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
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Durations, enterFade, enterUp, PopIn, PressableScale, Spring } from '@/components/motion';
import {
  MaxContentWidth,
  Radius,
  softShadow,
  Spacing,
  spaceIconName,
  type Palette,
  type TypographyVariant,
} from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
type PaletteColor = keyof Palette;

// ---------------------------------------------------------------------
// 文字
// ---------------------------------------------------------------------
type AppTextProps = TextProps & { variant?: TypographyVariant; color?: PaletteColor };

export function AppText({ variant = 'body', color = 'text', style, ...rest }: AppTextProps) {
  const theme = useTheme();
  const type = useTypography();
  return <Text style={[type[variant], { color: theme[color] }, style]} {...rest} />;
}

/** 蛍光ペンを引いた文字（AppText の中で使う） */
export function Highlight({ children }: PropsWithChildren) {
  const theme = useTheme();
  return <Text style={{ backgroundColor: theme.marker }}>{children}</Text>;
}

// ---------------------------------------------------------------------
// アイコン
// ---------------------------------------------------------------------
export function Icon({ name, size = 20, color = 'text' }: { name: IconName; size?: number; color?: PaletteColor }) {
  const theme = useTheme();
  return <Ionicons name={name} size={size} color={theme[color]} />;
}

/** うすい色の四角の中にアイコンを置く */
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
        backgroundColor: tint ? `${tint}1F` : theme.primarySoft,
        borderRadius: size >= 56 ? Radius.large : Radius.medium,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: tint ? `${tint}66` : theme.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={name} size={size * 0.48} color={color} />
    </View>
  );
}

/** スペースのアイコン */
export function SpaceBadge({ icon, color, size = 44 }: { icon: string; color: string; size?: number }) {
  return <IconBadge name={spaceIconName(icon)} tint={color} size={size} />;
}

// ---------------------------------------------------------------------
// 紙・飾り
// ---------------------------------------------------------------------
/**
 * 以前の「方眼の点の紙」。背景はテーマの一色にしたので、今は何も描かない。
 * 古い画面がまだ置いていても困らないように残している（新しく使わないこと）
 */
export function PaperBackground() {
  return null;
}

/** マスキングテープ（カードの上のふちに貼る飾り） */
export function Tape({ style, width = 72 }: { style?: StyleProp<ViewStyle>; width?: number }) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        { position: 'absolute', top: -9, left: 18, width, height: 18, backgroundColor: theme.marker, opacity: 0.85 },
        { transform: [{ rotate: '-2deg' }] },
        style,
      ]}
    />
  );
}

/** ハンコ（「今日」「済」など。四角い枠の朱色の文字） */
export function Stamp({
  label,
  size = 40,
  color,
  tilt = -5,
}: {
  label: string;
  size?: number;
  /** 指定しないときはテーマのアクセントカラー */
  color?: string;
  tilt?: number;
}) {
  const theme = useTheme();
  const type = useTypography();
  const c = color ?? theme.primary;
  const fontSize = label.length <= 1 ? size * 0.4 : size * 0.32;
  return (
    <View
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderWidth: 1.5,
        borderColor: c,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: `${tilt}deg` }],
      }}>
      <Text style={{ fontFamily: type.title.fontFamily, fontSize, lineHeight: fontSize * 1.2, color: c }}>{label}</Text>
    </View>
  );
}

/** 墨の線（区切り） */
export function Rule({ thick, style }: { thick?: boolean; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[{ height: thick ? 2 : StyleSheet.hairlineWidth, backgroundColor: thick ? theme.line : theme.border }, style]} />;
}

// ---------------------------------------------------------------------
// 画面の外枠（スクロールでき、幅が広い画面では中央に寄せる）
// ---------------------------------------------------------------------
export function Screen({
  children,
  scroll = true,
  style,
  footer,
  bottomInset = 0,
}: PropsWithChildren<{
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  footer?: ReactNode;
  /** 下に空ける高さ（中身を浮いたタブバーの下まで流すとき、最後が隠れないように） */
  bottomInset?: number;
}>) {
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
        <ScrollView
          contentContainerStyle={[styles.scrollContent, bottomInset > 0 && { paddingBottom: bottomInset }]}
          keyboardShouldPersistTaps="handled">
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
  const type = useTypography();
  const isDisabled = disabled || loading;
  const look = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary, shadow: theme.shadow },
    secondary: { bg: theme.surface, fg: theme.text, border: theme.border, shadow: theme.shadow },
    ghost: { bg: 'transparent', fg: theme.text, border: theme.border, shadow: null },
    danger: { bg: 'transparent', fg: theme.danger, border: theme.danger, shadow: null },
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
        look.shadow && !isDisabled ? softShadow(look.shadow) : null,
        isDisabled && styles.disabled,
      ]}>
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={look.fg} />}
          <Text style={[compact ? type.label : type.heading, { color: look.fg }]}>{title}</Text>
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
  const type = useTypography();
  // 書いている間は、枠の色をなめらかにテーマの色へ
  const focus = useSharedValue(0);
  const border = theme.border;
  const line = theme.primary;
  const borderStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(focus.get(), [0, 1], [border, line]),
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
          type.body,
          multiline && styles.inputMultiline,
          { color: theme.text, backgroundColor: theme.surface },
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
// カード（細い枠と、やわらかい影）
// ---------------------------------------------------------------------
export function Card({
  children,
  onPress,
  style,
}: PropsWithChildren<{ onPress?: () => void; style?: StyleProp<ViewStyle> }>) {
  const theme = useTheme();
  const cardStyle = [
    styles.card,
    { backgroundColor: theme.surface, borderColor: theme.border },
    softShadow(theme.shadow),
    style,
  ];
  if (!onPress) return <View style={cardStyle}>{children}</View>;
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} scaleTo={0.98} dimTo={0.9} style={cardStyle}>
      {children}
    </PressableScale>
  );
}

/** 見出し（見出しの書体と、下に細い線） */
export function SectionTitle({ icon, title, right }: { icon?: IconName; title: string; right?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.sectionTitle, { borderBottomColor: theme.border }]}>
      {icon && <Icon name={icon} size={17} color="primary" />}
      <AppText variant="title" style={[styles.flex, styles.sectionTitleText]} numberOfLines={1}>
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
  const type = useTypography();
  const fg = selected ? theme.primary : theme.textSecondary;
  const content = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: selected ? theme.primarySoft : theme.surface,
          borderColor: selected ? theme.primary : theme.border,
        },
      ]}>
      {icon && <Ionicons name={icon} size={13} color={fg} />}
      <Text style={[type.small, { color: fg }, selected && { fontFamily: type.label.fontFamily }]} numberOfLines={1}>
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

/** 切り替え（下線のタブ。選んだ項目の下の朱の線が、横にすべって動く） */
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
  const type = useTypography();
  const [width, setWidth] = useState(0);
  const count = Math.max(options.length, 1);
  const index = Math.max(
    options.findIndex((o) => o.value === value),
    0,
  );
  const itemWidth = width > 0 ? width / count : 0;
  const position = useSharedValue(index);
  useEffect(() => {
    position.set(withSpring(index, Spring));
  }, [index, position]);
  const bar = useAnimatedStyle(() => ({
    width: itemWidth,
    transform: [{ translateX: position.get() * itemWidth }],
  }));

  return (
    <View
      style={[styles.segment, { borderBottomColor: theme.line }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {options.map((option) => {
        const selected = option.value === value;
        const fg = selected ? theme.text : theme.textSecondary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={styles.segmentItem}>
            {option.icon && <Ionicons name={option.icon} size={16} color={fg} />}
            <Text style={[selected ? type.label : type.small, { color: fg }]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
      {itemWidth > 0 && (
        <Animated.View pointerEvents="none" style={[styles.segmentBar, { backgroundColor: theme.primary }, bar]} />
      )}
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
      style={[styles.error, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  disabled: { opacity: 0.5 },
  scrollContent: { flexGrow: 1 },
  screenInner: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    padding: Spacing.three + 2,
    gap: Spacing.four,
  },
  button: {
    minHeight: 50,
    borderRadius: Radius.medium,
    borderCurve: 'continuous',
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
    borderRadius: Radius.medium,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    // Web で出る黒い枠線を消す（代わりに枠の色でフォーカスを示す）
    outlineStyle: 'solid',
    outlineWidth: 0,
  } as TextStyle,
  inputMultiline: { minHeight: 110, textAlignVertical: 'top' },
  card: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionTitleText: { fontSize: 19, lineHeight: 27 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
    maxWidth: 220,
  },
  segment: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: Spacing.one,
  },
  segmentBar: { position: 'absolute', left: 0, bottom: -1, height: 3 },
  error: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'flex-start',
    padding: Spacing.two + 2,
    borderRadius: Radius.medium,
    borderWidth: 1,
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
