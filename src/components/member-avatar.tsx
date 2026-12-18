import { StyleSheet, Text, View } from 'react-native';

import { Radius, SpaceTones } from '@/constants/theme';
import { useFontNames } from '@/hooks/use-theme';

/** ユーザーごとに決まった色（いつも同じ人は同じ色になる） */
export function memberTone(userId: string | null): string {
  if (!userId) return SpaceTones[SpaceTones.length - 1].color;
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return SpaceTones[hash % SpaceTones.length].color;
}

/** メンバーのアイコン（丸の中に名前の 1 文字目を、その人の色で表示する） */
export function MemberAvatar({ userId, name, size = 44 }: { userId: string | null; name: string; size?: number }) {
  const tone = memberTone(userId);
  const fonts = useFontNames();
  const initial = Array.from(name.trim())[0] ?? '?';
  return (
    <View
      accessible={false}
      style={[
        styles.box,
        { width: size, height: size, backgroundColor: `${tone}1F`, borderColor: `${tone}80` },
      ]}>
      <Text style={{ fontFamily: fonts.bold, color: tone, fontSize: size * 0.42, lineHeight: size * 0.6 }}>
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', borderRadius: Radius.round, borderWidth: StyleSheet.hairlineWidth },
});
