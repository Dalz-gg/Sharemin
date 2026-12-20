import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { MemberAvatar } from '@/components/member-avatar';
import { FadeInView, PressableScale } from '@/components/motion';
import { AppText, EmptyState, ErrorText, Icon, Screen } from '@/components/ui';
import { Spacing, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import { memberDisplayName } from '@/lib/spaces';
import { getOrCreateDm } from '@/lib/talk';

/** 新しいトーク：話しかけるメンバーを選ぶ画面 */
export default function NewTalkScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const { spaceId, members } = useSpace();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const others = members.filter((m) => m.user_id !== userId);

  async function start(otherUserId: string) {
    if (busyId) return;
    setBusyId(otherUserId);
    setError(null);
    try {
      const conversation = await getOrCreateDm(spaceId, otherUserId);
      router.replace({
        pathname: '/space/[spaceId]/chat/[conversationId]',
        params: { spaceId, conversationId: conversation.id },
      });
    } catch (e) {
      setError(toMessage(e));
      setBusyId(null);
    }
  }

  if (others.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon="people-outline"
          title="ほかのメンバーがいません"
          message="スペース設定から招待コードを作って、友達を招待しましょう。"
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppText color="textSecondary">話しかけるメンバーを選んでください。2 人だけのトークになります。</AppText>
      <ErrorText message={error} />
      <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {others.map((member, index) => {
          const name = memberDisplayName(member);
          return (
            <FadeInView
              key={member.user_id}
              index={index}
              style={
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.border,
                }
              }>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`${name}とトーク`}
                onPress={() => start(member.user_id)}
                disabled={busyId !== null}
                scaleTo={0.98}
                style={styles.row}>
                <MemberAvatar userId={member.user_id} name={name} size={40} />
                <AppText variant="heading" numberOfLines={1} style={styles.flex}>
                  {name}
                </AppText>
                {busyId === member.user_id ? (
                  <ActivityIndicator color={theme.primary} />
                ) : (
                  <Icon name="chatbubble-outline" size={18} color="primary" />
                )}
              </PressableScale>
            </FadeInView>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // 角の丸いカード：細い枠だけ（行は細い線で区切る）
  group: {
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three - 4,
    paddingHorizontal: Spacing.three,
  },
  flex: { flex: 1 },
});
