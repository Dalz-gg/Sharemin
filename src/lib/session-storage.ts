// スマホ（iOS / Android）用：ログイン状態を端末内に保存するための localStorage を用意する
import 'expo-sqlite/localStorage/install';

export const sessionStorage: Storage = globalThis.localStorage;
