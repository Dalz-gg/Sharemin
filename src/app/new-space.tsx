import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SpaceAppearancePicker } from '@/components/space-appearance-picker';
import { AppText, Button, ErrorText, Screen, SpaceBadge, TextField } from '@/components/ui';
import { DEFAULT_SPACE_COLOR, DEFAULT_SPACE_ICON, Spacing } from '@/constants/theme';
import { toMessage } from '@/lib/errors';
import { createSpace } from '@/lib/spaces';

export default function NewSpaceScreen() {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>(DEFAULT_SPACE_ICON);
  const [color, setColor] = useState<string>(DEFAULT_SPACE_COLOR);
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
        <AppText variant="title">{name.trim() || 'スペースの名前'}</AppText>
      </View>

      <TextField
        label="名前"
        value={name}
        onChangeText={setName}
        placeholder="例：親友3人、京都旅行メンバー"
        maxLength={30}
      />
      <SpaceAppearancePicker icon={icon} color={color} onChangeIcon={setIcon} onChangeColor={setColor} />

      <ErrorText message={error} />
      <Button title="作成する" onPress={submit} loading={loading} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
});
