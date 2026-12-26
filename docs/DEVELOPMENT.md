# 開発メモ（Claude の作業セッション向け）

Sharemin（シェアミン）は、友達とリスト・予定・メモ・トーク・写真を共有するアプリです。
開発は Claude の作業セッションを **5 つの担当** に分けて進めます。どのセッションも、まずこのファイルと
README.md・AGENTS.md を読んでから作業してください。

- 持ち主（ユーザー）はプログラミング初心者で、Windows を使い、日本語で話します。**返事・画面の文字・コードのコメントはすべて日本語**にしてください。
- 設計書（Claude Docs）：https://claude.ai/artifact/NnkXWECkS12c8iLvMtCGsr

## 技術構成

- Expo SDK 58 + Expo Router（`src/app`、typed routes、React Compiler）、React Native 0.88、React 19、TypeScript
- Supabase（supabase-js v2）：Auth、Postgres + RLS、Realtime（postgres_changes）、Storage（写真）
- Expo の API は覚えている内容を信じず、`https://docs.expo.dev/<ページ>.md` を読んでから使う（AGENTS.md 参照）
- パッケージの追加は `npx expo install <名前>`（api.expo.dev につながらない環境では `EXPO_OFFLINE=1` を前に付ける）

## 担当の分け方

| 担当 | 主なファイル |
| --- | --- |
| **ホーム・その他** | `(tabs)/index.tsx`、`(tabs)/_layout.tsx`、ログイン・新規登録、スペース一覧・作成・参加、設定（`profile.tsx`・`my-settings.tsx`・`switch.tsx`・`appearance-settings.tsx`）、スペース設定、**アルバム**（`albums.tsx`・`album/`・`album-form.tsx`・`photo/`・`lib/albums.ts`・`photo-grid.tsx`）、**共通部品**（`components/ui.tsx`・`constants/theme.ts`・`lib/space-context.tsx` など）、README、公開準備 |
| **リスト** | `(tabs)/lists.tsx`、`wish/`、`wish-form.tsx`、`components/lists/`、`lib/lists.ts`・`lib/wishes.ts`・`lib/list-reminders*.ts`、`date-field` |
| **カレンダー** | `(tabs)/calendar.tsx`、`event-form.tsx`、`calendar-settings.tsx`、`calendar-search.tsx`、`lib/events.ts`、`lib/reminders*.ts`、`lib/calendar-*.ts`、`lib/device-calendar*.ts`、`lib/holidays.ts`、`components/calendar/`、`time-field`、`event-row.tsx` |
| **ノート** | `(tabs)/notes.tsx`、`doc/`、`lib/documents.ts`・`lib/note-design.ts`・`lib/note-photos.ts`、`components/documents/`、`diary-form.tsx`、`memo/`、`lib/diary.ts`・`lib/memos.ts`・`lib/memo-format.ts`、`mood-mark.tsx` |
| **トーク** | `(tabs)/talk.tsx`、`chat/`、`talk-new.tsx`、`lib/talk.ts`、`member-avatar.tsx`、`components/talk/` |

- 自分の担当のファイルを中心に変えます。
- 他の担当のファイルを変える必要があるときは、ユーザーに伝えてから**最小限**にします。
- 共通部品（`ui.tsx`・`theme.ts`）は、新しい部品を**足す**のは自由です。今ある部品の見た目や引数を変えるのは「ホーム・その他」の担当です。
- みんなで少しずつ書き足すファイル：`src/app/space/[spaceId]/_layout.tsx`（画面の登録）、`src/lib/errors.ts`（エラーの日本語訳）、`package.json`、`app.json`
  - 行を足すだけにして、他の行は消さないでください。

## デザインのルール（ユーザーの強い希望）

- **カラフルな絵文字は使わない**（画面にもデータの初期値にも）。アイコンは Ionicons の outline を `Icon` / `IconBadge`（`ui.tsx`）で使う。
- **動きは `src/components/motion.tsx` の部品でそろえる**。押せる物は `PressableScale`（押すと少しへこむ）、一覧の項目は `FadeInView index={何番目か}`（順に下からすっと出る）、アイコンやバッジは `PopIn`（その場ですっと出る）。`Button`・`Card`・`Chip`・`IconButton`・`SegmentedControl`・`Screen` などの `ui.tsx` の部品には、最初から動きが入っている。
  - **大きくなってから縮む（ぽよんと弾む）動きは使わない**（ユーザーの要望：ださくて遅い）。`ZoomIn`・`BounceIn`・`withSequence` で拡大してから戻す動きは禁止。動きは短く（`Durations`：140〜220ms）。
  - Web で位置がずれる不具合があるため、Reanimated の動きに `withInitialValues` は使わない。
- **デザインの方針は「紙と墨」を残して、引き算ですっきり**（2026-12-19にユーザーが「もっとシンプルですっきり」と希望。飾りは効く場所だけに小さく・うすく残し、枠と影の両方を強くしない）
  - **背景はテーマの一色**（`theme.background`）。方眼の点（`PaperBackground`）はやめた（今は何も描かない部品として残っているだけ。使わない）。
  - **角の丸みは機能に合わせて `Radius` から選ぶ**。何でも丸くも、何でも四角にもしない。`borderRadius` に数字を直接書かない。
    - `small`(6) 小さな札・タグ・写真の内側 / `medium`(10) ボタン・入力欄・アイコンの台・ドロップダウン / `large`(14) カード・シート / `bubble`(18) トークの吹き出しなど、やわらかく見せたいもの / `pill` チップ・下のタブバー・浮いたボタン（FAB は丸か pill） / `round` アバター・丸いボタン。
    - ハンコ（`Stamp`）とテープ（`Tape`）は角のまま（紙の手ざわりとして残す）。iOS では `borderCurve: 'continuous'` を添えるときれい。
  - カード・札は `Card`：細い枠（`theme.border`）だけ。**影は付けない**（枠と影の両方を強くしない）。ボタンも影なしで、塗りと細い枠だけで見分ける。影（`softShadow`）は下タブバーなど浮いているものだけに弱く使う。**墨の太い枠（`theme.line` の 1px 以上の枠）とずらした影はもう使わない**（`hardShadow` は今はやわらかい影を返す古い名前）。
  - 見出しは `SectionTitle`（見出しの書体だけ。下線は引かず、余白で区切る）。大きな見出しは `AppText variant="display"`/`"title"`。
  - 日付・番号・件数などの英数字は `variant="meta"`（等幅）。「01」「THU」「2026.12.17」のように小さく添える。
  - 飾り：今日・済などは `Stamp`（ハンコ）、強調は `Highlight`（蛍光ペン）、カードの上のふちに `Tape`、区切りは `Rule`。使いすぎない。
  - 選んでいる物は `primary`（文字・枠）と `primarySoft`（下地）で示す。切り替えは `SegmentedControl`（下線のタブ）。
  - **下のタブバーは、浮いたすりガラスのバー**（`src/components/glass-tab-bar.tsx`）。タブの中の画面は、下にバーの高さ分の空き（`sceneStyle` の paddingBottom）が自動で入る。ホームだけは中身がバーの下まで流れる（`Screen bottomInset={useTabBarInset()}`）。画面の下に置く浮いたボタンなどは、この空きの上に置かれる。
  - **ホームはタイル式**（`src/components/home/home-tiles.tsx`・`src/lib/home-tiles.ts`）。上に日付とあいさつ、その下に横長・正方形のタイル。並びと表示するタイルは「ホームを並び替え」かタイルの長押しで変えられ、端末にスペースごとに保存する。スマホでは長押しドラッグで並び替え（gesture-handler の Pan＋持ち上げ時点のスロットへの挿入判定、矢印ボタンは Web のみ）。タイルの背景は一部だけ薄い色（記念日・日記・やりたいこと・カウントダウン）で、残りは白（surface）のまま。新しいタイルは `HomeTiles` と `HomeTile` の switch に足す（はじめはホームに出ず、「追加できるタイル」に並ぶ）。
- **最初の画面は、前回開いていたスペース**（`src/lib/last-space.ts`）。ヘッダーは左上＝スペースの切り替えだけ（`switch.tsx`、`SpaceSwitchList`）、右上の人＝自分の設定（`my-settings.tsx`：そのスペースでの名前・アイコン写真、アカウント、カラーテーマ、書体）、その左＝スペース設定（`settings.tsx`：種類・メンバー・権限・名前とアイコン）。作る・参加はスペースの外の設定（`/profile` の `SpaceSwitcher`）にある。カレンダーだけヘッダーを出さない（`calendar.tsx` の `headerShown: false`）。`router.dismissTo('/')` は「スペースの外へ出る」意味になり、最初の画面が前回のスペース（なければ最初のスペース）へ送り直す。
- **色は `useTheme()` のパレットから取り、直接書かない**。カラーテーマは 8 つ（海＝初期値・和紙・森・夕暮れ・桜・藤・珈琲・墨）で、それぞれ紙・墨・アクセント（`primary`）・差し色（`accent`）・蛍光ペン（`marker`）・影（`shadow`）・土曜の青（`info`）を持つ。ライト・ダークの両方で見やすくする。
- **文字は `AppText` の variant を使う**。書体は設定で 7 つから選べる（ゴシック＝初期値・スタンダード＝見出し明朝＋本文ゴシック・明朝・丸ゴシック・教科書体・手書き風・ドット）。
  - `fontFamily` を直接書くときは、`useFontNames()`（regular / bold / display / mono）から取る。`useTypography()` で variant の形も取れる。
  - `FontFamily`・`Typography`（theme.ts）を直接使うと、書体を変えたときに古い書体のまま残ることがあるので、新しいコードでは使わない。`StyleSheet.create` の中に書体を書かない（描くときに hook から入れる）。
- 余白は `Spacing` を使う。
- 画面の部品は `ui.tsx` の Screen・Button・TextField・Card・SectionTitle・Chip・SegmentedControl・Stamp・EmptyState などを使い、見た目をそろえる。

## データベース（Supabase）

- SQL は `supabase/migrations/` に **番号順**。
  - いまあるもの：0001 土台、0002 リスト、0003 予定、0004 メモ・ノート・日記、0005 トーク、0006 アルバム、0007 リストの作り直し（やりたいこと・TODO）、0008 ノートのデコレーション・メモのホワイトボード・みんなの気分、0009 スペースの種類（2人用・グループ）、0010 やりたいことの写真（複数枚）、0011 日記のコメント・ブックマーク、0012 トークの写真・返信・リアクション、0013 日記のリアクション、0014 やりたいことのやりたい度（5段階評価）・コメント、0015 設定まわりの再編（スペースごとの名前・アイコン写真、スペースのアイコン写真、権限の変更。写真は Storage の `icons`、表示名の解決は `memberDisplayName`／`memberName`、アバター写真は `MemberAvatar` がスペース内では自動で引く）。0015 未実行でも列なしフォールバックで壊れない（`isSettingsMigrationMissing` で案内を出す）。0016 照会カレンダー（`calendar_feeds`、本人だけが読める .ics のリンク。予定は Edge Function `supabase/functions/calendar-feed` がそのつど取りに行き、アプリの `src/lib/calendar-feeds.ts` が ical.js で読み解いて、端末のカレンダーと同じ `device` の形でカレンダーに重ねる）。0017 ノートの共同編集・コメント・いいね（公開ノートはメンバー全員が update でき、公開範囲は作った人だけが変えられる。`note_comments`・`note_likes`。同時に編集したときは `src/lib/note-merge.ts` がページ・シール単位でまとめてから保存する）。
- Edge Function は `supabase/functions/` に置く（Deno。tsconfig の対象外）。ユーザーはダッシュボードの「Via Editor」で貼り付けて置く。
  - **一度ユーザーが実行した SQL は書き換えない**。変更は新しい番号のファイルで行う（例：`0007_lists_order.sql`）。
- 新しい番号を決めるのは、**コミットの直前に `git pull` してから**。
  - 他のセッションと番号がぶつかったら、後から来た方が番号を上げる。
- どのテーブルにも RLS を付ける。
  - 「スペースのメンバーだけ」が基本。
  - 判定には `is_space_member` / `is_space_owner` などの security definer 関数を使う。
  - 関数の実行権は authenticated だけに付ける。
- ポリシー名は 63 バイト以内にする（日本語は 1 文字 3 バイト）。
- 新しいテーブルは `supabase_realtime` に追加する（0002 の最後の `do $$ … $$` と同じ書き方）。
- ユーザーが実行する SQL ができたら、どのファイルを SQL Editor で実行するかを必ず伝える。

## 確かめ方（終わったと言う前に）

1. `npx tsc --noEmit` と `npx expo lint` が通ること。
   - 型エラーが「ルートが無い」というものなら、生成ファイルが古いだけ。`npx expo start` を一度起動して止めると直る。
2. Web 版で画面を確かめる。
   - 書き出し：`EXPO_PUBLIC_SUPABASE_URL=https://test.supabase.co EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx expo export -p web --clear --output-dir <作業用フォルダ>/web`
   - Playwright で開き、`page.route('https://test.supabase.co/**')` で Supabase の返事を偽物にして操作する。
   - スクリーンショットを撮って目で見る。明るいテーマとダークテーマの両方で確認する。
   - test.supabase.co は偽物の宛先なので、つながらない警告は無視してよい。そのホストを許可するよう頼まないこと。
3. SQL を変えたら、できればローカルの Postgres で権限ルールを試す（メンバー以外は見えない、他人のものは変えられない など）。
4. 実機・本物の Supabase で試していないことは、正直にユーザーに伝える。

## 保存（git）

- このプロジェクトでは `main` に直接コミットして push してよい（ユーザーの了承済み）。
- 5 つのセッションが同時に push するので、push の前に必ず `git pull --rebase origin main` をする。
  - ぶつかったら直してから push する。
- コミットメッセージは日本語。
- README の「いまできること」やロードマップを変えるときは、他の担当の行を消さない。
