/**
 * 書体のファイル
 * 選ばれた書体のセットだけを読み込みます（全部を最初に読むと重いため）。
 */
import { DotGothic16_400Regular } from '@expo-google-fonts/dotgothic16/400Regular';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import { KleeOne_400Regular } from '@expo-google-fonts/klee-one/400Regular';
import { KleeOne_600SemiBold } from '@expo-google-fonts/klee-one/600SemiBold';
import { ZenKakuGothicNew_400Regular } from '@expo-google-fonts/zen-kaku-gothic-new/400Regular';
import { ZenKakuGothicNew_700Bold } from '@expo-google-fonts/zen-kaku-gothic-new/700Bold';
import { ZenKakuGothicNew_900Black } from '@expo-google-fonts/zen-kaku-gothic-new/900Black';
import { ZenMaruGothic_400Regular } from '@expo-google-fonts/zen-maru-gothic/400Regular';
import { ZenMaruGothic_700Bold } from '@expo-google-fonts/zen-maru-gothic/700Bold';
import { ZenOldMincho_400Regular } from '@expo-google-fonts/zen-old-mincho/400Regular';
import { ZenOldMincho_700Bold } from '@expo-google-fonts/zen-old-mincho/700Bold';
import { ZenOldMincho_900Black } from '@expo-google-fonts/zen-old-mincho/900Black';
import { Yomogi_400Regular } from '@expo-google-fonts/yomogi/400Regular';
import { YuseiMagic_400Regular } from '@expo-google-fonts/yusei-magic/400Regular';
import * as Font from 'expo-font';

import { FontSets, type FontSetName } from '@/constants/theme';

const FontFiles: Record<string, number> = {
  DotGothic16_400Regular,
  Yomogi_400Regular,
  YuseiMagic_400Regular,
  IBMPlexMono_500Medium,
  KleeOne_400Regular,
  KleeOne_600SemiBold,
  ZenKakuGothicNew_400Regular,
  ZenKakuGothicNew_700Bold,
  ZenKakuGothicNew_900Black,
  ZenMaruGothic_400Regular,
  ZenMaruGothic_700Bold,
  ZenOldMincho_400Regular,
  ZenOldMincho_700Bold,
  ZenOldMincho_900Black,
};

/** その書体のセットに使うフォントを読み込む（読み込み済みのものは飛ばす） */
export async function loadFontSet(set: FontSetName) {
  const names = FontSets[set].names;
  const map: Record<string, number> = {};
  for (const name of new Set([names.regular, names.bold, names.display, names.mono])) {
    if (!Font.isLoaded(name)) map[name] = FontFiles[name];
  }
  if (Object.keys(map).length) await Font.loadAsync(map);
}

/** 設定画面で見本を出すために、ほかのセットもまとめて読み込む */
export async function loadAllFontSets() {
  await Promise.all((Object.keys(FontSets) as FontSetName[]).map((set) => loadFontSet(set).catch(() => {})));
}
