import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MemberAvatar } from '@/components/member-avatar';
import { FadeInView, PressableScale } from '@/components/motion';
import { ChatView } from '@/components/talk/chat-view';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Loading,
  Screen,
  SectionTitle,
  SpaceBadge,
} from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import {
  fetchConversations,
  formatListTime,
  getOrCreateDm,
  subscribeToSpaceMessages,
  type ConversationSummary,
} from '@/lib/talk';

/**
 * トークのタブ
 * ・2人用のスペース：相手とのトークをそのまま開く
 * ・グループのスペース：スペースのみんなのトークと、メンバーとの DM の一覧
 */
export default function TalkTab() {
  const { space } = useSpace();
  if (space?.kind === 'pair') return <PairTalk />;
  return <GroupTalkList />;
}

/** 2人用のスペース：相手との 1 対 1 のトークをすぐに表示する */
function PairTalk() {
  const userId = useUserId();
  const { spaceId, members, reloadMembers } = useSpace();
  const partnerId = members.find((m) => m.user_id !== userId)?.user_id ?? null;
  // 用意できたトーク（または失敗の理由）。相手が変わったら作り直す
  const [result, setResult] = useState<{
    partnerId: string;
    id: string | null;
    error: string | null;
  } | null>(null);

  // 相手がまだいないときは、開くたびにメンバーを読み直す（招待した相手が入ったらすぐ始められるように）
  useFocusEffect(
    useCallback(() => {
      if (!partnerId) reloadMembers();
    }, [partnerId, reloadMembers]),
  );

  // 相手とのトークを用意する（はじめて開いたときに作られる）
  useEffect(() => {
    if (!partnerId) return;
    let active = true;
    getOrCreateDm(spaceId, partnerId)
      .then((c) => {
        if (active) setResult({ partnerId, id: c.id, error: null });
      })
      .catch((e) => {
        if (active) setResult({ partnerId, id: null, error: toMessage(e) });
      });
    return () => {
      active = false;
    };
  }, [spaceId, partnerId]);

  if (!partnerId) {
    return (
      <Screen>
        <EmptyState
          icon="chatbubbles-outline"
          title="相手を待っています"
          message="スペース設定の招待コードを相手に送ってください。相手が参加すると、ここで 2 人のトークができます。"
          action={
            <Button
              title="招待する"
              icon="person-add-outline"
              onPress={() =>
                router.push({
                  pathname: '/space/[spaceId]/settings',
                  params: { spaceId },
                })
              }
            />
          }
        />
      </Screen>
    );
  }

  if (!result || result.partnerId !== partnerId) return <Loading />;

  if (!result.id) {
    return (
      <Screen>
        <ErrorText message={result.error} />
      </Screen>
    );
  }

  return <ChatView key={result.id} conversationId={result.id} inTab />;
}

function GroupTalkList() {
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

      {group && (
        <FadeInView index={0}>
          <GroupRow summary={group} />
        </FadeInView>
      )}

      <FadeInView index={1}>
        <SectionTitle
          icon="chatbubble-ellipses-outline"
          title="個別のトーク"
          right={
            <Button
              title="新しいトーク"
              icon="create-outline"
              variant="secondary"
              compact
              onPress={() =>
                router.push({
                  pathname: '/space/[spaceId]/talk-new',
                  params: { spaceId },
                })
              }
            />
          }
        />
      </FadeInView>
      {dms.length === 0 ? (
        <FadeInView index={2}>
          <AppText color="textSecondary">
            まだ 1 対 1 のトークはありません。「新しいトーク」からメンバーを選んで話しかけてみましょう。
          </AppText>
        </FadeInView>
      ) : (
        <DmGroup dms={dms} />
      )}
    </Screen>
  );
}

function openChat(spaceId: string, conversationId: string) {
  router.push({
    pathname: '/space/[spaceId]/chat/[conversationId]',
    params: { spaceId, conversationId },
  });
}

/** 最後のメッセージの 1 行 */
function usePreview() {
  const userId = useUserId();
  const { memberName } = useSpace();
  return (summary: ConversationSummary, withName: boolean) => {
    if (!summary.last_message_id) return 'まだメッセージはありません';
    const who = summary.last_sender_id === userId ? 'あなた' : withName ? memberName(summary.last_sender_id) : '';
    const text = summary.last_deleted
      ? 'メッセージを取り消しました'
      : summary.last_body || (summary.last_has_image ? '写真を送りました' : '');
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
        <SpaceBadge icon={space.icon} color={space.color} photoPath={space.icon_path} size={48} />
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
        <FadeInView
          key={dm.conversation_id}
          index={index + 2}
          style={
            index > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: theme.border,
            }
          }>
          <PressableScale
            accessibilityRole="button"
            onPress={() => openChat(spaceId, dm.conversation_id)}
            scaleTo={0.98}
            style={[styles.row, styles.dmRow]}>
            <MemberAvatar userId={dm.other_user_id} name={memberName(dm.other_user_id)} size={44} />
            <RowBody
              title={memberName(dm.other_user_id)}
              subtitle={preview(dm, false)}
              time={formatListTime(dm.last_created_at)}
              unread={dm.unread_count}
            />
          </PressableScale>
        </FadeInView>
      ))}
    </View>
  );
}

function RowBody({ title, subtitle, time, unread }: { title: string; subtitle: string; time: string; unread: number }) {
  const theme = useTheme();
  return (
    <View style={styles.body}>
      <View style={styles.line}>
        <AppText variant="heading" numberOfLines={1} style={styles.flexShrink}>
          {title}
        </AppText>
        <AppText variant="meta" color={unread > 0 ? 'primary' : 'textTertiary'}>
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
          // 未読の数：丸いバッジ
          <View style={[styles.badge, { backgroundColor: theme.primary }]} accessibilityLabel={`未読 ${unread}件`}>
            <AppText variant="meta" color="onPrimary" style={styles.badgeText}>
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
  dmRow: {
    paddingVertical: Spacing.three - 2,
    paddingHorizontal: Spacing.three,
  },
  // 角の丸いカード：細い枠だけ（行は細い線で区切る）
  group: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  body: { flex: 1, gap: 2 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  flexShrink: { flexShrink: 1 },
  badge: {
    borderRadius: Radius.pill,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12, letterSpacing: 0 },
});
