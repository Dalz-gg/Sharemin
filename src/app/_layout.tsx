import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';

import { SetupNotice } from '@/components/setup-notice';
import { Loading } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[scheme];
  const baseTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.border,
    },
  };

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
  const isSignedIn = session !== null;

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return <Loading />;

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      {/* ログインしていないときだけ開ける画面 */}
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ title: '新規登録' }} />
      </Stack.Protected>

      {/* ログインしているときだけ開ける画面 */}
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen name="index" options={{ title: 'Sharemin' }} />
        <Stack.Screen name="new-space" options={{ title: 'スペースを作る', presentation: 'modal' }} />
        <Stack.Screen name="join" options={{ title: '招待コードで参加', presentation: 'modal' }} />
        <Stack.Screen name="profile" options={{ title: 'プロフィール' }} />
        <Stack.Screen name="space/[spaceId]" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
