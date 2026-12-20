/** Supabase などから返ってきたエラーを、画面に出す日本語の文に変える */
export function toMessage(error: unknown): string {
  const raw =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error);

  const known: [string, string][] = [
    ['Invalid login credentials', 'メールアドレスかパスワードが違います。'],
    ['Email not confirmed', 'メールアドレスの確認がまだです。届いたメールのリンクを開いてください。'],
    ['User already registered', 'このメールアドレスはすでに登録されています。ログインしてください。'],
    ['Password should be at least', 'パスワードは 6 文字以上にしてください。'],
    ['Unable to validate email address', 'メールアドレスの形式が正しくありません。'],
    ['rate limit', '短い時間に何度も試したため、少し待ってからもう一度お試しください。'],
    ['invalid_code', '招待コードが見つかりません。コードを確かめてください。'],
    ['expired_code', 'この招待コードは期限切れです。新しいコードをもらってください。'],
    ['code_used_up', 'この招待コードは使える人数に達しました。新しいコードをもらってください。'],
    ['not_a_member', 'このスペースのメンバーではありません。'],
    ['assignee_not_member', '担当にできるのは、このスペースのメンバーだけです。'],
    ['event_not_editable', 'この予定を変更・削除できるのは、作った人とスペースのオーナーだけです。'],
    ['events_check', '終わりの時刻は、始まりより後にしてください。'],
    ['dm_self', '自分とはトークできません。'],
    ['dm_not_member', 'トークできるのは、このスペースのメンバーだけです。'],
    ['conversation_not_found', 'トークが見つかりません。メンバーから外れた可能性があります。'],
    ['message_deleted', 'このメッセージはすでに取り消されています。'],
    ['row-level security policy for table "messages"', 'このトークにはメッセージを送れません。'],
    ['reply_not_found', '返信先のメッセージが見つかりません。'],
    ['message_image_invalid', '写真を送れませんでした。もう一度ためしてください。'],
    ['row-level security policy for table "message_reactions"', 'このトークにはリアクションできません。'],
    ['documents_one_diary_per_day', 'この日の日記はもう書いてあります。日記は 1 日 1 件までです。'],
    ['documents_note_needs_title', 'ノートのタイトルを入力してください。'],
    ['documents_memo_needs_body', 'メモの内容を入力してください。'],
    ['documents_diary_needs_date', '日記の日付を選んでください。'],
    ['document_not_editable', '変更できませんでした。書いた人だけが変更できます（共有の付箋はメンバー全員が変更できます）。'],
    ["table 'public.diary_comments'", 'データベースの更新が必要です。0011_diary_social.sql を SQL Editor で実行してください。'],
    ["table 'public.diary_bookmarks'", 'データベースの更新が必要です。0011_diary_social.sql を SQL Editor で実行してください。'],
    ["table 'public.diary_reactions'", 'データベースの更新が必要です。0013_diary_reactions.sql を SQL Editor で実行してください。'],
    ['media_permission_denied', '写真に保存できません。設定アプリで、このアプリが写真を追加できるように許可してください。'],
    ['documents_content_size', 'ノートのデザインが大きすぎます。ページや飾りを減らしてください。'],
    ['function public.space_moods', 'データベースの更新が必要です。0008_notes_board.sql を SQL Editor で実行してください。'],
    ["table 'public.board_strokes'", 'データベースの更新が必要です。0008_notes_board.sql を SQL Editor で実行してください。'],
    ['column documents.content does not exist', 'データベースの更新が必要です。0008_notes_board.sql を SQL Editor で実行してください。'],
    ['album_not_editable', 'このアルバムを変更・削除できるのは、作った人とスペースのオーナーだけです。'],
    ['photo_not_editable', 'この写真を変更・削除できるのは、追加した人・アルバムを作った人・オーナーだけです。'],
    ['comment_not_deletable', 'このコメントは削除できません。'],
    ['cover_not_in_album', '表紙にできるのは、このアルバムの写真だけです。'],
    ['album_not_found', 'アルバムが見つかりません。削除された可能性があります。'],
    ['photo_not_found', '写真が見つかりません。削除された可能性があります。'],
    ['albums_title_check', 'アルバムの名前は 1〜40 文字にしてください。'],
    ['wish_not_found', 'やりたいことが見つかりません。削除された可能性があります。'],
    ['wish_not_deletable', 'このやりたいことを削除できるのは、追加した人とスペースのオーナーだけです。'],
    ["table 'public.wish_ratings'", 'データベースの更新が必要です。0014_wish_ratings_comments.sql を SQL Editor で実行してください。'],
    ["table 'public.wish_comments'", 'データベースの更新が必要です。0014_wish_ratings_comments.sql を SQL Editor で実行してください。'],
    ['wish_ratings_rating_check', 'やりたい度は 1〜5 で選んでください。'],
    ['wish_comments_body_check', 'コメントは 1〜500 文字にしてください。'],
    ['wishes_title_check', 'タイトルは 1〜100 文字にしてください。'],
    ['Payload too large', '写真のサイズが大きすぎます。'],
    ['mime type', 'この形式の画像は追加できません。'],
    ['pair_full', 'このスペースは 2人用で、メンバーがすでに 2 人そろっています。'],
    ['pair_too_many', '3 人以上いるスペースは 2人用にできません。'],
    ['Network request failed', '通信できませんでした。インターネット接続を確かめてください。'],
    ['Failed to fetch', '通信できませんでした。インターネット接続を確かめてください。'],
  ];

  for (const [needle, message] of known) {
    if (raw.toLowerCase().includes(needle.toLowerCase())) return message;
  }
  return `エラーが起きました：${raw}`;
}
