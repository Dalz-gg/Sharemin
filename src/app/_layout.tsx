import { ZenMaruGothic_400Regular } from '@expo-google-fonts/zen-maru-gothic/400Regular';
import { ZenMaruGothic_700Bold } from '@expo-google-fonts/zen-maru-gothic/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';

import { SetupNotice } from '@/components/setup-notice';
import { Loading } from '@/components/ui';
import { FontFamily } from '@/constants/theme';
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
  const { palette, scheme } = useAppTheme();
  const [fontsLoaded, fontError] = useFonts({ ZenMaruGothic_400Regular, ZenMaruGothic_700Bold });

  // 画面の枠（ヘッダーやタブ）にもテーマの色とフォントを使う
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    const regular = { fontFamily: FontFamily.regular, fontWeight: '400' as const };
    const bold = { fontFamily: FontFamily.bold, fontWeight: '700' as const };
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
  }, [palette, scheme]);

  // フォントの読み込みに失敗しても、端末の標準フォントで続ける
  if (!fontsLoaded && !fontError) return null;

  return (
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
  );
}

function RootNavigator() {
  const { session, isLoading } = useAuth();
  const screenOptions = useStackScreenOptions();
  const isSignedIn = session !== null;

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return <Loading />;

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
