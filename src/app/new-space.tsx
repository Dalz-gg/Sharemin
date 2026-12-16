import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText, Button, ErrorText, Screen, SpaceBadge, TextField } from '@/components/ui';
import { SpaceColors, SpaceIcons, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { toMessage } from '@/lib/errors';
import { createSpace } from '@/lib/spaces';

export default function NewSpaceScreen() {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>(SpaceIcons[0]);
  const [color, setColor] = useState<string>(SpaceColors[0]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    if (!name.trim()) return setError('スペースの名前を入力してください。');
    setLoading(true);
    try {
      const space = await createSpace(name.trim(), icon, color);
      router.dismissTo({ pathname: '/space/[spaceId]', params: { spaceId: space.id } });
    } catch (e) {
      setError(toMessage(e));
      setLoading(false);
    }
  }

  return (
    <Screen>
      <View style={styles.preview}>
        <SpaceBadge icon={icon} color={color} size={72} />
        <AppText variant="heading">{name.trim() || 'スペースの名前'}</AppText>
      </View>

      <TextField
        label="名前"
        value={name}
        onChangeText={setName}
        placeholder="例：親友3人、京都旅行メンバー"
        maxLength={30}
      />

      <AppText variant="label">アイコン</AppText>
      <View style={styles.choices}>
        {SpaceIcons.map((item) => (
          <Pressable
            key={item}
            accessibilityLabel={`アイコン ${item}`}
            onPress={() => setIcon(item)}
            style={[
              styles.choice,
              { borderColor: item === icon ? theme.primary : theme.border },
            ]}>
            <Text style={styles.choiceEmoji}>{item}</Text>
          </Pressable>
        ))}
      </View>

      <AppText variant="label">色</AppText>
      <View style={styles.choices}>
        {SpaceColors.map((item) => (
          <Pressable
            key={item}
            accessibilityLabel={`色 ${item}`}
            onPress={() => setColor(item)}
            style={[
              styles.colorChoice,
              { backgroundColor: item, borderColor: item === color ? theme.text : 'transparent' },
            ]}
          />
        ))}
      </View>

      <ErrorText message={error} />
      <Button title="作成する" onPress={submit} loading={loading} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceEmoji: { fontSize: 24 },
  colorChoice: { width: 40, height: 40, borderRadius: 20, borderWidth: 3 },
});
