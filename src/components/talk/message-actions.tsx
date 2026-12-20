import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { enterUp, PressableScale } from '@/components/motion';
import { AppText, Icon, type IconName } from '@/components/ui';
import { MaxContentWidth, Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { messagePreview, Reactions, type Message, type ReactionKind } from '@/lib/talk';

/**
 * メッセージを長押ししたときに下から出るメニュー。
 * 上にリアクション、下に「返信・編集・送信取り消し」を並べる。
 */
export function MessageActions({
  message,
  mine,
  canPost,
  myReaction,
  onClose,
  onReact,
  onReply,
  onEdit,
  onDelete,
}: {
  message: Message | null;
  mine: boolean;
  canPost: boolean;
  myReaction: ReactionKind | null;
  onClose: () => void;
  onReact: (reaction: ReactionKind | null) => void;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const visible = message !== null;
  // 文字のメッセージだけ編集できる（写真だけのメッセージは文が無いので編集しない）
  const canEdit = mine && canPost && !!message?.body && !message?.image_path;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="メニューを閉じる"
        onPress={onClose}
        style={[styles.backdrop, { backgroundColor: `${theme.text}55` }]}
      />
      <Animated.View
        // 下からふわっと出す
        entering={enterUp()}
        style={[
          styles.sheet,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.three),
          },
        ]}>
        {message && (
          <View style={styles.inner}>
            <View style={[styles.preview, { backgroundColor: theme.background, borderColor: theme.border }]}>
              {message.image_path && <Icon name="image-outline" size={16} color="textSecondary" />}
              <AppText variant="small" color="textSecondary" numberOfLines={2} style={styles.flex}>
                {messagePreview(message)}
              </AppText>
            </View>

            {canPost && (
              <View style={styles.reactions} accessibilityLabel="リアクション">
                {Reactions.map((r) => {
                  const selected = myReaction === r.kind;
                  return (
                    <PressableScale
                      key={r.kind}
                      accessibilityRole="button"
                      accessibilityLabel={selected ? `${r.label}を外す` : r.label}
                      accessibilityState={{ selected }}
                      onPress={() => onReact(selected ? null : r.kind)}
                      scaleTo={0.88}
                      style={styles.reaction}>
                      <View
                        style={[
                          styles.reactionBox,
                          // 丸いボタン。選んでいるものはテーマの色
                          selected
                            ? { backgroundColor: theme.primarySoft, borderColor: theme.primary }
                            : { backgroundColor: theme.background, borderColor: theme.border },
                        ]}>
                        <Icon name={r.icon} size={24} color={selected ? 'primary' : 'text'} />
                      </View>
                      <AppText variant="small" color={selected ? 'text' : 'textSecondary'} style={styles.reactionLabel}>
                        {r.label}
                      </AppText>
                    </PressableScale>
                  );
                })}
              </View>
            )}

            <View style={[styles.group, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              {canPost && <ActionRow icon="arrow-undo-outline" label="返信する" onPress={onReply} first />}
              {canEdit && <ActionRow icon="create-outline" label="編集する" onPress={onEdit} />}
              {mine && (
                <ActionRow icon="trash-outline" label="送信を取り消す" onPress={onDelete} danger first={!canPost} />
              )}
              {!canPost && !mine && (
                <View style={styles.action}>
                  <AppText variant="small" color="textSecondary">
                    このトークには、もう送ったりリアクションしたりできません。
                  </AppText>
                </View>
              )}
            </View>

            <ActionRow icon="close-outline" label="閉じる" onPress={onClose} plain />
          </View>
        )}
      </Animated.View>
    </Modal>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  danger,
  first,
  plain,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  first?: boolean;
  plain?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        plain && styles.plain,
        !first &&
          !plain && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.border,
          },
        pressed && { backgroundColor: theme.surfaceMuted },
      ]}>
      <Icon name={icon} size={20} color={danger ? 'danger' : plain ? 'textSecondary' : 'text'} />
      <AppText variant="heading" color={danger ? 'danger' : plain ? 'textSecondary' : 'text'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    // 下から出るシート：上の角だけ丸く、細い枠
    borderTopLeftRadius: Radius.large,
    borderTopRightRadius: Radius.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.three,
  },
  preview: {
    borderRadius: Radius.medium,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  reactions: { flexDirection: 'row', justifyContent: 'space-between' },
  reaction: { alignItems: 'center', gap: 2, minWidth: 48 },
  reactionBox: {
    borderRadius: Radius.round,
    width: 48,
    height: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionLabel: { fontSize: 10, lineHeight: 14 },
  group: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three,
  },
  plain: { justifyContent: 'center' },
});
