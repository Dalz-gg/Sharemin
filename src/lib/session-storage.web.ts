// Web 用：ブラウザの localStorage にログイン状態を保存する
export const sessionStorage: Storage | undefined =
  typeof window === 'undefined' ? undefined : window.localStorage;
