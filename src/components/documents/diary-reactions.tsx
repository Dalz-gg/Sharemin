/** 日記の気分・コメントへのリアクション（1 人 1 つ。付け替え・取り消しができる） */
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FadeInView, PopIn } from '@/components/motion';
import { AppText } from '@/components/ui';
import { mix, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { DiaryReactions, diaryReactionInfo, type DiaryReaction, type DiaryReactionKind } from '@/lib/diary';
import { useSpace } from '@/lib/space-context';

export function ReactionBar({
  reactions,
  userId,
  canReact,
  onPick,
  compact,
  showNames,
}: {
  /** この対象（気分 or コメント）へのリアクション */
  reactions: DiaryReaction[];
  userId: string;
  /** 自分の気分・コメントには付けられない（届いたものを見るだけ） */
  canReact: boolean;
  onPick: (kind: DiaryReactionKind | null) => void;
  compact?: boolean;
  /** だれが付けたかも表示する */
  showNames?: boolean;
}) {
  const theme = useTheme();
  const { memberName } = useSpace();
  const [open, setOpen] = useState(false);
  const mine = reactions.find((r) => r.user_id === userId)?.reaction ?? null;
  const groups = DiaryReactions.map((info) => ({
    info,
    users: reactions.filter((r) => r.reaction === info.kind).map((r) => r.user_id),
  })).filter((g) => g.users.length > 0);
  const size = compact ? 14 : 18;

  function pick(kind: DiaryReactionKind) {
    setOpen(false);
    onPick(mine === kind ? null : kind);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {groups.map(({ info, users }) => {
          const selected = users.includes(userId);
          return (
            <PopIn key={info.kind}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${info.label} ${users.length}`}
                disabled={!canReact}
                onPress={() => pick(info.kind)}
                style={[
                  styles.chip,
                  compact && styles.chipCompact,
                  {
                    backgroundColor: selected ? mix(info.color, '#FFFFFF', 0.82) : theme.surfaceMuted,
                    borderColor: selected ? info.color : 'transparent',
                  },
                ]}>
                <Ionicons name={info.icon} size={size} color={info.color} />
                <AppText
                  variant="small"
                  style={selected ? { color: mix(info.color, '#000000', 0.25) } : undefined}
                  color={selected ? undefined : 'textSecondary'}>
                  {users.length}
                </AppText>
              </Pressable>
            </PopIn>
          );
        })}
        {canReact && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="リアクションする"
            onPress={() => setOpen((v) => !v)}
            hitSlop={6}
            style={[
              styles.chip,
              compact && styles.chipCompact,
              styles.add,
              {
                borderColor: theme.border,
                backgroundColor: open ? theme.primarySoft : 'transparent',
              },
            ]}>
            <Ionicons name="happy-outline" size={size} color={open ? theme.primary : theme.textSecondary} />
            <Ionicons name="add" size={size - 4} color={open ? theme.primary : theme.textSecondary} />
          </Pressable>
        )}
      </View>

      {open && (
        <FadeInView style={[styles.picker, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {DiaryReactions.map((info) => (
            <Pressable
              key={info.kind}
              accessibilityRole="button"
              accessibilityLabel={info.label}
              onPress={() => pick(info.kind)}
              style={({ pressed }) => [
                styles.pickItem,
                { opacity: pressed ? 0.6 : 1 },
                mine === info.kind && {
                  backgroundColor: mix(info.color, '#FFFFFF', 0.82),
                },
              ]}>
              <Ionicons name={info.icon} size={26} color={info.color} />
              <AppText variant="small" color="textSecondary">
                {info.label}
              </AppText>
            </Pressable>
          ))}
        </FadeInView>
      )}

      {showNames && reactions.length > 0 && (
        <AppText variant="small" color="textTertiary">
          {reactions
            .map(
              (r) => `${r.user_id === userId ? '自分' : memberName(r.user_id)}：${diaryReactionInfo(r.reaction).label}`,
            )
            .join('　')}
        </AppText>
      )}
    </View>
  );
}

/** 表やカレンダーのマスに付ける小さな印（いちばん新しいリアクション） */
export function ReactionBadge({ reactions, size = 20 }: { reactions: DiaryReaction[]; size?: number }) {
  const theme = useTheme();
  if (reactions.length === 0) return null;
  const latest = diaryReactionInfo(reactions[reactions.length - 1].reaction);
  return (
    <View
      style={[
        styles.badge,
        {
          minWidth: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.surface,
          borderColor: theme.border,
        },
      ]}>
      <Ionicons name={latest.icon} size={size * 0.62} color={latest.color} />
      {reactions.length > 1 && (
        <AppText
          variant="small"
          style={[styles.badgeCount, { fontSize: size * 0.5, lineHeight: size * 0.7 }]}
          color="textSecondary">
          {reactions.length}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  chipCompact: { paddingHorizontal: Spacing.two, paddingVertical: 2, gap: 3 },
  add: { borderStyle: 'dashed', gap: 0 },
  picker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Radius.large,
    padding: Spacing.one,
  },
  pickItem: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.one + 2,
    paddingHorizontal: Spacing.one,
    borderRadius: Radius.medium,
    minWidth: 52,
  },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 2,
    gap: 1,
  },
  badgeCount: { fontWeight: '700' },
});
