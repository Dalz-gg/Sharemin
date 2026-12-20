# Sharemin（シェアミン）

友達と「やりたいこと・予定・思い出」をまとめて共有するアプリです。
iPhone・Android・Web の 3 つに、1 つのコードで対応しています（Expo + Supabase）。

設計書：https://claude.ai/artifact/NnkXWECkS12c8iLvMtCGsr

## いまできること（フェーズ6まで）

- メールアドレスとパスワードで新規登録・ログイン
- スペース（共有グループ）を作り、招待コードで友達を呼ぶ
  - 「2人用」（2 人まで）か「グループ」を選べる。スペース一覧も 2 人用とグループで分けて表示
- **ホーム**：近い予定・記念日（あと◯日）、新しい写真、メンバー、招待。タイルは並び替え・追加・外すができ（スマホはタイルを長押ししてドラッグ、または下の「ホームを並び替え」。Webは矢印ボタン）、追加できるタイルには「やりたいこと」（やりたい度が高い順）・「最近のメモ」・「カウントダウン」（次の予定までの日数）もあります
- **やりたいこと**（スペースのみんなで共有）
  - 横長のカードで一覧。種類（やりたい・買いたい・行きたい・食べたい・読みたい・観たい・聴きたい・やめたい・祝いたい・○○たい）ごとにプルダウンで絞り込み
  - 写真を何枚でも（10 枚まで。1 枚目が表紙）、場所（Google マップを埋め込み）、期限（日時か「いつか」）、リンク、通知
  - **やりたい度**：メンバー各自が星 1〜5 で評価できる（変更・取り消しも可能）。一覧のカードに平均と評価した人数が出て、「優先度順」に並び替えると平均の高い順に並ぶ。詳細ではメンバーごとの評価も見られる
  - **コメント**：詳細画面でメンバーがコメントできる（自分のコメントは削除可能）
  - 「完了にする」で「完了済み」に思い出として残る
- **カレンダー**：年 → 月 → 日ごと（1日・2日・3日・週）の表示。左右にスライドで前後へ。月曜はじまり、土曜は青・日曜と祝日は赤
  - 月の表示は画面いっぱいの大きさで、日付の下に予定の札（何日かにまたがる予定は帯）が出ます。やりたいことの期限も表示
  - 予定の検索・これからの予定の一覧、カレンダーの設定（表示のしかた・色・文字の大きさ・週の始まりなど）
  - iPhone のカレンダー（iCloud など）の読み込み（開発ビルドのみ。Expo Go では使えません）
  - リマインダー通知（スマホのみ。初めて設定するときに通知の許可を聞きます）
- **ノート**
  - **メモ**：iPhone のメモの「共有メモ」のように、メンバーみんなで同じメモを書ける。タイトル・見出し・太字・下線・取り消し線・マーカー・文字の色・箇条書き・チェックリスト・引用など。ほかの人の変更はすぐ反映され、「○○さんが編集をしました」とお知らせ。ハイライトでだれがどの行を書いたか分かる
  - **ノート**：思い出アルバムノート。ページごとに背景（白紙・罫線・方眼・写真など）、写真 1〜12 枚の配置の型、写真のふち、デザインテンプレート、シール・マスキングテープ・文字で自由にデコレーションできる。開くとまず読む画面になり、「編集する」で編集、「ダウンロード（スマホは写真に保存）」でページを画像として保存できる
  - **日記**：メンバー（縦）× 日付（横）の表で、みんなの気分を一覧できる。マスを押すと日記とコメント。本文を非公開にしても気分は見える。写真（4 枚まで）・ブックマーク・検索。右上のボタンで 1 人ずつの月のカレンダー表示（記録の日数・連続日数）。相手の気分やコメントにリアクションできる
- **トーク**：スペースのみんなでのトークと、メンバーとの 1 対 1 のトーク。既読と未読の数
  - 2人用のスペースでは、トークのタブを開くとすぐ相手とのトークになる
  - 写真を送る、返信、編集、送信取り消し、リアクション（メッセージを長押し。Web ではクリック）
- **アルバム**（ホームから開く）：旅行やイベントごとにアルバムを作り、みんなで写真を追加
  - 写真は自動で小さくしてから保存（通信量の節約）。スペースのメンバーだけが見られます
  - いいね・コメント・説明文、アルバムの表紙を選ぶ
- 友達が追加・変更したものは、自分の画面にもすぐ反映される（リアルタイム）
- **設定**（ホームの上の部分から）
  - 左上のスペースの名前：スペースの切り替えだけ
  - 右上の人のアイコン：自分の設定。そのスペースでの名前とアイコン写真（スペースごとに変えられます。未設定なら全体の表示名）、アカウント（メール・ログアウト）、カラーテーマ、書体
  - その左の設定ボタン：スペース設定。スペースの種類、メンバーと権限（オーナー／メンバー。オーナーが変更できます）、スペースの名前とアイコン（記号＋色、または写真）

## 最新版に更新するとき

新しいフェーズのコードを取り込んだら、次の 3 つを行います。

```powershell
git pull
```

```powershell
npm install
```

そのあと Supabase の **SQL Editor** で、まだ実行していない `supabase/migrations/` の SQL を
**番号順に** 1 回ずつ実行します。すでに実行したものは実行しないでください（フェーズ6では `0006_albums.sql`）。
最後に `npx expo start` で起動し直してください。

**やりたい度とコメント（`0014_wish_ratings_comments.sql`）を使うとき**は、次の順番で行います。

1. ブラウザで https://supabase.com/ を開き、Sharemin のプロジェクトを選ぶ
2. 左のメニューの **SQL Editor** を押す
3. パソコンで `supabase/migrations/0014_wish_ratings_comments.sql` をメモ帳などで開き、中身をすべてコピーする
4. SQL Editor の入力欄に貼り付けて、右下の **Run** を押す（「Success」と出れば OK。1 回だけ実行します）
5. アプリを起動し直す（`npx expo start`）

この SQL を実行するまでは、やりたいことの一覧は今までどおり見られますが、やりたい度とコメントは使えません（画面にその案内が出ます）。

**設定まわりの再編（`0015_space_profiles_icons.sql`）を使うとき**も、同じ順番でこの SQL を 1 回だけ実行してください。この SQL を実行するまでは、アプリは今までどおり動きますが、スペースごとの名前・アイコン写真と、権限の変更は使えません（設定画面にその案内が出ます）。

**照会カレンダー（iCloud などのリンクの読み込み、`0016_calendar_feeds.sql`）を使うとき**は、次の 2 つを 1 回ずつ行います。

1. 上と同じ順番で、`supabase/migrations/0016_calendar_feeds.sql` を SQL Editor で実行する
2. 予定を読み込む Edge Function を置く
   1. Supabase のダッシュボードの左のメニューで **Edge Functions** を開く
   2. **Deploy a new function** →「**Via Editor**」を選ぶ
   3. 名前を `calendar-feed` にする（この名前でないと動きません）
   4. パソコンで `supabase/functions/calendar-feed/index.ts` をメモ帳などで開き、中身をすべてコピーして、エディタの中身と入れ替えて **Deploy** を押す
   5. 置いた `calendar-feed` を開き、**Details**（設定）の「**Verify JWT with legacy secret**」（JWT の確認）を**オフ**にして保存する。オフにしないと、アプリから呼べないことがあります（ログインしている本人かどうかは、関数の中で確かめています）

使い方：カレンダーの下に浮かぶカレンダーのボタン（カレンダーの設定）→「照会カレンダー（iCloud など）」→「リンクを追加」。

## 準備（Windows）

### 1. パソコンに入れるもの

1. **Node.js**：https://nodejs.org/ から「LTS」版をダウンロードし、初期設定のまま進める
2. **Git**：https://git-scm.com/download/win からダウンロードし、初期設定のまま進める
3. **VS Code**（おすすめ）：https://code.visualstudio.com/

スタートメニューから「PowerShell」を開き、次の 2 つを順に実行します。バージョン番号が出れば成功です。

```powershell
node -v
```

```powershell
git --version
```

### 2. コードを手元に持ってくる

PowerShell で、保存したいフォルダに移動してから実行します（例：ドキュメント）。

```powershell
cd $HOME\Documents
```

```powershell
git clone https://github.com/Dalz-gg/Sharemin.git
```

```powershell
cd Sharemin
```

```powershell
npm install
```

### 3. Supabase の準備

1. https://supabase.com/ でアカウントを作り、「New project」でプロジェクトを作る
   - Region（地域）は **Northeast Asia (Tokyo)** を選ぶ
   - Database Password は自分だけが分かる場所に保存する（アプリには書きません）
2. 左のメニューの **SQL Editor** を開き、このリポジトリの `supabase/migrations/` にある SQL を
   **番号順に**（`0001_foundation.sql` → `0002_lists.sql` → `0003_events.sql` → `0004_documents.sql` → `0005_talk.sql` → `0006_albums.sql` → `0007_lists_v2.sql` → `0008_notes_board.sql` → `0009_space_kind.sql` → `0010_wish_photos.sql` → `0011_diary_social.sql` → `0012_talk_v2.sql` → `0013_diary_reactions.sql` → `0014_wish_ratings_comments.sql` → `0015_space_profiles_icons.sql` → `0016_calendar_feeds.sql`）1 つずつ、中身をすべて貼り付けて **Run** を押す
   （「Success」と出れば OK。テーブルと権限ルール、リアルタイム配信、写真の保存場所（Storage の `photos`）ができます）
3. **開発中だけのおすすめ設定**：Authentication → Sign In / Providers → Email の
   **Confirm email** をオフにする。オフにすると、登録してすぐログインできます
   （オンのままだと、登録後に届くメールのリンクを開く必要があります）
4. Project Settings → **API Keys** を開き、次の 2 つを控える
   - Project URL（`https://xxxx.supabase.co`）
   - **Publishable key**（`sb_publishable_` で始まるもの）
   - `secret` と書かれたキーは絶対にアプリに書かないでください

### 4. 接続情報を書く

`.env.example` をコピーして `.env.local` を作ります。

```powershell
Copy-Item .env.example .env.local
```

```powershell
notepad .env.local
```

メモ帳が開いたら、2 行の値を自分の Project URL と Publishable key に書き換えて保存します。
`.env.local` は GitHub には保存されません。

### 5. Expo アカウントでサインインする（iPhone で試す場合は必須）

iPhone の Expo Go で開くには、パソコンの Expo CLI とスマホの Expo Go が
**同じ Expo アカウント**でサインインしている必要があります（Android は不要）。

1. アカウントが無ければ https://expo.dev/signup で無料で作る
2. パソコンでサインインする

   ```powershell
   npx expo login
   ```

3. スマホの Expo Go を開き、右上の人のアイコンから同じアカウントでサインインする
4. 確かめたいときは、パソコンで次を実行するとサインイン中のアカウント名が出ます

   ```powershell
   npx expo whoami
   ```

### 6. 起動する

```powershell
npx expo start
```

- **スマホで試す**：スマホに「Expo Go」アプリを入れ、画面に出た QR コードを読み取る
  （iPhone はカメラアプリで、Android は Expo Go の中で読み取ります）。
  パソコンとスマホは同じ Wi‑Fi につないでください。つながらないときは次のコマンドで起動し直します。

  ```powershell
  npx expo start --tunnel
  ```

- **パソコンのブラウザで試す**：起動中の画面で `w` キーを押す
- 止めるときは `Ctrl + C`
- Expo Go では通知について「not fully supported in Expo Go」という警告が出ますが、
  このアプリが使う「スマホの中で予約する通知」は動くので気にしなくて大丈夫です

## よく使うコマンド

| やりたいこと | コマンド |
| --- | --- |
| アプリを起動する | `npx expo start` |
| 型のチェック | `npm run typecheck` |
| 書き方のチェック | `npm run lint` |
| 最新のコードを取り込む | `git pull` |

## フォルダの構成

```
src/
  app/                 画面（ファイル 1 つが 1 画面）
    _layout.tsx        全体の枠。ログイン状態で見せる画面を切り替える
    sign-in.tsx        ログイン
    sign-up.tsx        新規登録
    index.tsx          スペース一覧
    new-space.tsx      スペースを作る
    join.tsx           招待コードで参加
    profile.tsx        スペースの外の設定（スペースがまだ無いとき）
    space/[spaceId]/
      (tabs)/          スペースの中の 5 つのタブ
      wish/[wishId].tsx やりたいことの詳細（表紙・地図・完了）
      wish-form.tsx    やりたいことを追加する・編集する
      event-form.tsx   予定・記念日を作る・編集する
      doc/[docId].tsx  メモ・ノート・日記を書く
      chat/[conversationId].tsx トーク画面
      talk-new.tsx     新しいトークを始める
      albums.tsx       アルバム一覧
      album/[albumId].tsx アルバムの中身・写真の追加
      photo/[photoId].tsx 写真（いいね・コメント）
      settings.tsx     スペース設定（種類・メンバー・権限・名前とアイコン）
      switch.tsx       スペースの切り替えだけ
      my-settings.tsx  自分の設定（そのスペースでの名前・写真、アカウント、テーマ、書体）
  components/ui.tsx    ボタンや入力欄などの共通部品（デザインはここで統一）
  constants/theme.ts   カラーテーマ・フォント・アイコン・余白
  lib/                 Supabase との通信、ログイン状態など
supabase/migrations/   データベースの設計（SQL）
```

## 開発ロードマップ

1. 土台 ✓
2. リスト 3 種（やりたいこと・TODO・欲しいもの） ✓
3. カレンダー（予定・記念日・通知） ✓
4. メモ・ノート・日記 ✓ ← ここで友達と使い始める（MVP）
5. トーク（DM） ✓
6. アルバム ✓
7. **仕上げと公開** ← 次はここ
