import { StyleSheet, Text, View } from 'react-native';

import { FontFamily, SpaceTones } from '@/constants/theme';

/** ユーザーごとに決まった色（いつも同じ人は同じ色になる） */
export function memberTone(userId: string | null): string {
  if (!userId) return SpaceTones[SpaceTones.length - 1].color;
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return SpaceTones[hash % SpaceTones.length].color;
}

/** メンバーの丸いアイコン（名前の 1 文字目を、その人の色で表示する） */
export function MemberAvatar({ userId, name, size = 44 }: { userId: string | null; name: string; size?: number }) {
  const tone = memberTone(userId);
  const initial = Array.from(name.trim())[0] ?? '?';
  return (
    <View
      accessible={false}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: `${tone}22` },
      ]}>
      <Text style={[styles.initial, { color: tone, fontSize: size * 0.42, lineHeight: size * 0.6 }]}>
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: FontFamily.bold },
});
