/**
 * アプリ全体で使う見た目の部品（デザインの方針「紙と墨」を残して、引き算ですっきり）
 * ・背景はテーマの一色。カードは細い枠を主役にし、影は付けない
 * ・飾り（テープ・ハンコ・蛍光ペン）は小さく・うすくして、効く場所だけに残す
 * ・角の丸みは機能に合わせて Radius から選ぶ（何でも丸くはしない。ハンコやテープは角のまま）
 * ・見出しは見出し用の書体、日付や番号は meta（等幅の英数字）
 * 色は useTheme()、文字は useTypography()、余白は Spacing だけを使い、統一感を保ちます。
 */
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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
  mix,
  Radius,
  Spacing,
  spaceIconName,
  type Palette,
  type TypographyVariant,
} from '@/constants/theme';
import { useTheme, useTypography } from '@/hooks/use-theme';
import { useIconUrls } from '@/lib/icons';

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

/** 蛍光ペンを引いた文字（AppText の中で使う）。主張しすぎないよう、背景色へ寄せてうすくする */
export function Highlight({ children }: PropsWithChildren) {
  const theme = useTheme();
  return <Text style={{ backgroundColor: mix(theme.marker, theme.background, 0.45) }}>{children}</Text>;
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
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={name} size={size * 0.48} color={color} />
    </View>
  );
}

/** スペースのアイコン */
export function SpaceBadge({
  icon,
  color,
  size = 44,
  photoPath,
}: {
  icon: string;
  color: string;
  size?: number;
  /** スペースのアイコン写真（Storage の icons）。あれば写真、なければ記号＋色 */
  photoPath?: string | null;
}) {
  const urls = useIconUrls([photoPath]);
  const url = photoPath ? urls[photoPath] : undefined;
  if (url) {
    return (
      <Image
        accessible={false}
        source={{ uri: url }}
        contentFit="cover"
        style={{
          width: size,
          height: size,
          borderRadius: size >= 56 ? Radius.large : Radius.medium,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: color,
        }}
      />
    );
  }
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

/** マスキングテープ（カードの上のふちに貼る飾り）。小さく・うすくして主張を弱める */
export function Tape({ style, width = 56 }: { style?: StyleProp<ViewStyle>; width?: number }) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        { position: 'absolute', top: -6, left: 18, width, height: 12, backgroundColor: theme.marker, opacity: 0.55 },
        { transform: [{ rotate: '-1deg' }] },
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
  tilt = -3,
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
        borderWidth: 1,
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
  scrollEnabled = true,
}: PropsWithChildren<{
  scroll?: boolean;
  /** ドラッグ中など、一時的にスクロールを止めたいとき */
  scrollEnabled?: boolean;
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
          keyboardShouldPersistTaps="handled"
          scrollEnabled={scrollEnabled}>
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
  // 影は付けない。塗り（primary）と細い枠（それ以外）だけで見分ける
  const look = {
    primary: { bg: theme.primary, fg: theme.onPrimary, border: theme.primary },
    secondary: { bg: theme.surface, fg: theme.text, border: theme.border },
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
  accessory,
  ...rest
}: TextInputProps & {
  label: string;
  hint?: string;
  /** 入力欄の右はしに置くもの（パスワードの目のボタンなど） */
  accessory?: ReactNode;
}) {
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
      <View>
      <AnimatedTextInput
        placeholderTextColor={theme.textTertiary}
        multiline={multiline}
        style={[
          styles.input,
          type.body,
          multiline && styles.inputMultiline,
          { color: theme.text, backgroundColor: theme.surface },
          accessory ? styles.inputWithAccessory : null,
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
      {accessory && <View style={styles.accessory}>{accessory}</View>}
      </View>
      {hint && (
        <AppText variant="small" color="textTertiary">
          {hint}
        </AppText>
      )}
    </View>
  );
}

/** パスワードの入力欄（右の目のボタンで、入れた文字を見せる／隠す） */
export function PasswordField(props: Omit<TextInputProps, 'secureTextEntry'> & { label: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      accessory={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? 'パスワードを隠す' : 'パスワードを表示'}
          onPress={() => setShown((v) => !v)}
          hitSlop={8}
          style={({ pressed }) => [styles.eye, pressed && { opacity: 0.6 }]}>
          <Icon name={shown ? 'eye-off-outline' : 'eye-outline'} size={20} color="textSecondary" />
        </Pressable>
      }
    />
  );
}

// ---------------------------------------------------------------------
// カード（細い枠だけ。影は付けず、すっきり見せる）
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

/** 見出し（見出しの書体だけ。下線は引かず、余白で区切る） */
export function SectionTitle({ icon, title, right }: { icon?: IconName; title: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      {icon && <Icon name={icon} size={16} color="textSecondary" />}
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
      style={[styles.segment, { borderBottomColor: theme.border }]}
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
        <IconBadge name={icon} size={56} />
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
    padding: Spacing.three + 4,
    gap: Spacing.four,
  },
  button: {
    minHeight: 50,
    borderRadius: Radius.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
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
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    // Web で出る黒い枠線を消す（代わりに枠の色でフォーカスを示す）
    outlineStyle: 'solid',
    outlineWidth: 0,
  } as TextStyle,
  inputMultiline: { minHeight: 110, textAlignVertical: 'top' },
  inputWithAccessory: { paddingRight: 52 },
  accessory: { position: 'absolute', right: 4, top: 0, bottom: 0, justifyContent: 'center' },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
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
  },
  sectionTitleText: { fontSize: 18, lineHeight: 26 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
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
  segmentBar: { position: 'absolute', left: 0, bottom: -1, height: 2 },
  error: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'flex-start',
    padding: Spacing.two + 2,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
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
