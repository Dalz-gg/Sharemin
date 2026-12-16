import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { Fonts } from '@/constants/theme';

import { LogoMark } from './logo';
import { AppText, Card, Screen } from './ui';

/** Supabase の接続情報（.env.local）がまだ無いときに出す案内 */
export function SetupNotice() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <Screen style={{ justifyContent: 'center' }}>
      <LogoMark size={48} />
      <AppText variant="display">Sharemin の準備</AppText>
      <AppText color="textSecondary">Supabase への接続情報がまだ設定されていません。</AppText>
      <Card style={{ gap: 8 }}>
        <AppText variant="label">1. プロジェクトの一番上に「.env.local」というファイルを作る</AppText>
        <AppText variant="label">2. 次の 2 行を書き、自分の値に置き換える</AppText>
        <AppText variant="small" style={{ fontFamily: Fonts.mono }}>
          EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co{'\n'}
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx
        </AppText>
        <AppText variant="label">3. ターミナルで npx expo start をやり直す</AppText>
      </Card>
      <AppText color="textTertiary" variant="small">
        詳しい手順は README.md の「Supabase の準備」を見てください。
      </AppText>
    </Screen>
  );
}
