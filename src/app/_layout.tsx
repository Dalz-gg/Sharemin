import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { LaunchScreen } from '@/components/launch-screen';
import { SetupNotice } from '@/components/setup-notice';
import { modalScreenOptions, useStackScreenOptions } from '@/hooks/use-screen-options';
import { AuthProvider, useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { AppThemeProvider, useAppTheme } from '@/lib/theme-context';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <ThemedRoot />
    </AppThemeProvider>
  );
}

function ThemedRoot() {
  const { palette, scheme, fonts, fontsReady } = useAppTheme();

  // 画面の枠（ヘッダーやタブ）にもテーマの色とフォントを使う
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    const regular = { fontFamily: fonts.regular, fontWeight: '400' as const };
    const bold = { fontFamily: fonts.bold, fontWeight: '700' as const };
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.primary,
        background: palette.background,
        card: palette.background,
        text: palette.text,
        border: palette.border,
      },
      fonts: { regular, medium: bold, bold, heavy: bold },
    };
  }, [palette, scheme, fonts]);

  // 書体が読めたら、端末の起動画面をすぐ閉じて、アプリの起動アニメーションに切り替える
  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync();
  }, [fontsReady]);

  // 書体を読み込むまで待つ（失敗しても、端末の標準の書体で続ける）
  if (!fontsReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {isSupabaseConfigured ? (
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      ) : (
        <SetupNotice />
      )}
    </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const { session, isLoading } = useAuth();
  const screenOptions = useStackScreenOptions();
  const isSignedIn = session !== null;
  // 起動アニメーションを出し終えたか（アプリを起動するたびに 1 回だけ出す）
  const [launched, setLaunched] = useState(false);

  return (
    <View style={{ flex: 1 }}>
      {!isLoading && <AppStack isSignedIn={isSignedIn} screenOptions={screenOptions} />}
      {!launched && <LaunchScreen ready={!isLoading} onDone={() => setLaunched(true)} />}
    </View>
  );
}

function AppStack({
  isSignedIn,
  screenOptions,
}: {
  isSignedIn: boolean;
  screenOptions: ReturnType<typeof useStackScreenOptions>;
}) {
  return (
    <Stack screenOptions={screenOptions}>
      {/* ログインしていないときだけ開ける画面 */}
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ title: '新規登録' }} />
      </Stack.Protected>

      {/* ログインしているときだけ開ける画面 */}
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen name="index" options={{ title: 'Sharemin' }} />
        <Stack.Screen name="new-space" options={{ title: 'スペースを作る', ...modalScreenOptions }} />
        <Stack.Screen name="join" options={{ title: '招待コードで参加', ...modalScreenOptions }} />
        <Stack.Screen name="profile" options={{ title: '設定' }} />
        <Stack.Screen name="space/[spaceId]" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
