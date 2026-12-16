import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MemberAvatar } from '@/components/member-avatar';
import { AppText, Button, Card, ErrorText, Loading, Screen, SectionTitle, SpaceBadge } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import {
  fetchConversations,
  formatListTime,
  subscribeToSpaceMessages,
  type ConversationSummary,
} from '@/lib/talk';

/** トークのタブ：スペースのみんなのトークと、メンバーとの DM の一覧 */
export default function TalkTab() {
  const { spaceId } = useSpace();
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setConversations(await fetchConversations(spaceId));
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 新しいメッセージが来たら、一覧（最後のメッセージ・未読の数）を読み直す
  useEffect(() => subscribeToSpaceMessages(spaceId, load), [spaceId, load]);

  if (!conversations && !error) return <Loading />;

  const group = conversations?.find((c) => c.kind === 'space');
  const dms = conversations?.filter((c) => c.kind === 'dm') ?? [];

  return (
    <Screen>
      <ErrorText message={error} />

      {group && <GroupRow summary={group} />}

      <SectionTitle
        icon="chatbubble-ellipses-outline"
        title="メンバーとのトーク"
        right={
          <Button
            title="新しいトーク"
            icon="create-outline"
            variant="secondary"
            compact
            onPress={() => router.push({ pathname: '/space/[spaceId]/talk-new', params: { spaceId } })}
          />
        }
      />
      {dms.length === 0 ? (
        <AppText color="textSecondary">
          まだ 1 対 1 のトークはありません。「新しいトーク」からメンバーを選んで話しかけてみましょう。
        </AppText>
      ) : (
        <DmGroup dms={dms} />
      )}
    </Screen>
  );
}

function openChat(spaceId: string, conversationId: string) {
  router.push({ pathname: '/space/[spaceId]/chat/[conversationId]', params: { spaceId, conversationId } });
}

/** 最後のメッセージの 1 行 */
function usePreview() {
  const userId = useUserId();
  const { memberName } = useSpace();
  return (summary: ConversationSummary, withName: boolean) => {
    if (!summary.last_message_id) return 'まだメッセージはありません';
    const who =
      summary.last_sender_id === userId ? 'あなた' : withName ? memberName(summary.last_sender_id) : '';
    const text = summary.last_deleted ? 'メッセージを取り消しました' : (summary.last_body ?? '');
    return who ? `${who}：${text}` : text;
  };
}

function GroupRow({ summary }: { summary: ConversationSummary }) {
  const { space, spaceId, members } = useSpace();
  const preview = usePreview();
  if (!space) return null;
  return (
    <Card onPress={() => openChat(spaceId, summary.conversation_id)}>
      <View style={styles.row}>
        <SpaceBadge icon={space.icon} color={space.color} size={48} />
        <RowBody
          title={`${space.name}（${members.length}）`}
          subtitle={preview(summary, true)}
          time={formatListTime(summary.last_created_at)}
          unread={summary.unread_count}
        />
      </View>
    </Card>
  );
}

function DmGroup({ dms }: { dms: ConversationSummary[] }) {
  const theme = useTheme();
  const { spaceId, memberName } = useSpace();
  const preview = usePreview();
  return (
    <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {dms.map((dm, index) => (
        <Pressable
          key={dm.conversation_id}
          accessibilityRole="button"
          onPress={() => openChat(spaceId, dm.conversation_id)}
          style={({ pressed }) => [
            styles.row,
            styles.dmRow,
            index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
            pressed && { backgroundColor: theme.surfaceMuted },
          ]}>
          <MemberAvatar userId={dm.other_user_id} name={memberName(dm.other_user_id)} size={44} />
          <RowBody
            title={memberName(dm.other_user_id)}
            subtitle={preview(dm, false)}
            time={formatListTime(dm.last_created_at)}
            unread={dm.unread_count}
          />
        </Pressable>
      ))}
    </View>
  );
}

function RowBody({
  title,
  subtitle,
  time,
  unread,
}: {
  title: string;
  subtitle: string;
  time: string;
  unread: number;
}) {
  const theme = useTheme();
  return (
    <View style={styles.body}>
      <View style={styles.line}>
        <AppText variant="heading" numberOfLines={1} style={styles.flexShrink}>
          {title}
        </AppText>
        <AppText variant="small" color={unread > 0 ? 'primary' : 'textTertiary'}>
          {time}
        </AppText>
      </View>
      <View style={styles.line}>
        <AppText
          variant="small"
          color={unread > 0 ? 'text' : 'textSecondary'}
          numberOfLines={1}
          style={styles.flexShrink}>
          {subtitle}
        </AppText>
        {unread > 0 && (
          <View
            style={[styles.badge, { backgroundColor: theme.primary }]}
            accessibilityLabel={`未読 ${unread}件`}>
            <AppText variant="label" color="onPrimary" style={styles.badgeText}>
              {unread > 99 ? '99+' : unread}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  dmRow: { paddingVertical: Spacing.three - 2, paddingHorizontal: Spacing.three },
  group: { borderWidth: 1, borderRadius: Radius.large, overflow: 'hidden' },
  body: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  flexShrink: { flexShrink: 1 },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: Radius.pill,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12, lineHeight: 16 },
});
