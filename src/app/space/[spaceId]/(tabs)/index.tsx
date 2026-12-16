import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ErrorText, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { useSpace } from '@/lib/space-context';
import { fetchMembers, type SpaceMember } from '@/lib/spaces';

/** スペースのホーム。今はメンバーの表示と招待への案内だけ（フェーズ7で充実させる） */
export default function SpaceHomeTab() {
  const theme = useTheme();
  const { spaceId, space } = useSpace();
  const [members, setMembers] = useState<SpaceMember[]>([]);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchMembers(spaceId)
        .then(setMembers)
        .catch((e) => setError(toMessage(e)));
    }, [spaceId]),
  );

  const openSettings = () =>
    router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } });

  return (
    <Screen>
      <AppText variant="title">{space?.name}へようこそ</AppText>
      <ErrorText message={error} />

      <Card>
        <AppText variant="label">メンバー {members.length}人</AppText>
        <View style={styles.members}>
          {members.map((member) => (
            <View
              key={member.user_id}
              style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
              <AppText variant="small">
                {member.profile?.display_name || '名前なし'}
                {member.role === 'owner' ? '（オーナー）' : ''}
              </AppText>
            </View>
          ))}
        </View>
      </Card>

      {members.length <= 1 && (
        <Card>
          <AppText variant="heading">友達を招待しよう</AppText>
          <AppText color="textSecondary">
            招待コードを作って友達に送ると、このスペースに参加してもらえます。
          </AppText>
          <View style={styles.action}>
            <Button title="招待コードを作る" onPress={openSettings} />
          </View>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  members: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two },
  chip: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.one, borderRadius: 999 },
  action: { marginTop: Spacing.three },
});
