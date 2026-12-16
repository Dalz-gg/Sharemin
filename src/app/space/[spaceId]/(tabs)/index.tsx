import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, Screen, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useUserId } from '@/lib/auth';
import { useSpace } from '@/lib/space-context';

/** スペースのホーム。今はメンバーの表示と招待への案内（フェーズ7で充実させる） */
export default function SpaceHomeTab() {
  const userId = useUserId();
  const { spaceId, space, members, reloadMembers } = useSpace();

  useFocusEffect(
    useCallback(() => {
      reloadMembers();
    }, [reloadMembers]),
  );

  const openSettings = () => router.push({ pathname: '/space/[spaceId]/settings', params: { spaceId } });

  return (
    <Screen>
      <View style={styles.hero}>
        <AppText variant="small" color="textSecondary">
          ようこそ
        </AppText>
        <AppText variant="display">{space?.name}</AppText>
      </View>

      <Card style={styles.card}>
        <SectionTitle icon="people-outline" title={`メンバー ${members.length}人`} />
        <View style={styles.members}>
          {members.map((member) => (
            <Chip
              key={member.user_id}
              icon={member.role === 'owner' ? 'ribbon-outline' : 'person-outline'}
              label={`${member.profile?.display_name || '名前なし'}${member.user_id === userId ? '（自分）' : ''}`}
              selected={member.user_id === userId}
            />
          ))}
        </View>
      </Card>

      {members.length <= 1 && (
        <Card style={styles.card}>
          <SectionTitle icon="paper-plane-outline" title="友達を招待しよう" />
          <AppText color="textSecondary">
            招待コードを作って友達に送ると、このスペースに参加してもらえます。
          </AppText>
          <Button title="招待コードを作る" onPress={openSettings} />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.half, paddingTop: Spacing.two },
  card: { gap: Spacing.three },
  members: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
