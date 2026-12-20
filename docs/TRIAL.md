# 少人数で試してもらう（お金をかけずに）

ストアに出す前に、友達に無料で試してもらうための手順です。

| 相手のスマホ | 使ってもらう形 | お金 |
| --- | --- | --- |
| Android | アプリ（APK ファイル）をリンクから入れる | 無料（Expo の無料枠） |
| iPhone | Web 版を Safari で開き「ホーム画面に追加」 | 無料（Expo Hosting の無料枠） |

iPhone にアプリとして入れるには、Apple の開発者登録（年会費あり）が必要です。ストアに出すと決めたときに考えます。

データ（Supabase）はアプリ版も Web 版も同じなので、Android の人と iPhone の人が同じスペースで一緒に使えます。

---

## 0. はじめに 1 回だけ

1. https://expo.dev で無料のアカウントを作る。
2. PowerShell で Sharemin のフォルダに移動して、ログインする。

```powershell
npx eas-cli@latest login
npx eas-cli@latest init
```

`init` はこのアプリを Expo に登録するコマンドです。`app.json` に `projectId` が書き足されるので、GitHub に保存（コミット）してください。

3. Supabase の URL と publishable key を Expo に登録する（クラウドでアプリを作るときに使う）。
   `.env.local` に書いてあるものと同じ値です。**secret key やデータベースのパスワードは絶対に入れません。**

```powershell
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_URL --value "https://xxxx.supabase.co" --environment preview --environment production --visibility plaintext
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value "sb_publishable_xxxx" --environment preview --environment production --visibility plaintext
```

## 1. Android：アプリを作って配る

```powershell
npm run build:android
```

- 初回は「Android の鍵を作りますか？」と聞かれるので Yes。
- 無料枠は順番待ちがあり、10〜30 分ほどかかることがあります。
- 終わると、ダウンロード用のリンクと QR コードが出ます。これを友達に送ります。
- 友達は、リンクを開いて APK を入れます（「提供元不明のアプリ」の許可を求められたら許可）。

アプリを直したら、もう一度 `npm run build:android` をして、新しいリンクを送ります。

## 2. iPhone：Web 版を公開する

```powershell
npm run deploy:web
```

- 初回は、URL の名前（例：`sharemin` → `https://sharemin.expo.app`）を聞かれます。
- 友達は、その URL を **Safari** で開き、共有ボタン →「ホーム画面に追加」。アイコンから開けるようになります。
- 直したら、もう一度 `npm run deploy:web` をすれば、全員に反映されます。

## 3. Supabase の設定（Web 版を公開したら 1 回）

Supabase のダッシュボード → Authentication → URL Configuration で、

- **Site URL** を公開した Web 版の URL（例：`https://sharemin.expo.app`）にする
- **Redirect URLs** に同じ URL を足す

こうしないと、登録の確認メールのリンクがパソコンの localhost を開いてしまいます。

## 気をつけること

- Supabase の無料プランは、**1 週間だれも使わないと一時停止**します。ダッシュボードから再開できます。
- Expo の無料枠は、毎月決まった回数までアプリを作れます（月が変わると戻ります）。足りなくなっても勝手にお金はかかりません。
- Android のアプリには、アイコン・起動画面の色など、Expo Go では見られない部分も反映されます。
