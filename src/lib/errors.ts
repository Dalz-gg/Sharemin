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
    ['documents_one_diary_per_day', 'この日の日記はもう書いてあります。日記は 1 日 1 件までです。'],
    ['documents_note_needs_title', 'ノートのタイトルを入力してください。'],
    ['documents_memo_needs_body', 'メモの内容を入力してください。'],
    ['documents_diary_needs_date', '日記の日付を選んでください。'],
    ['Network request failed', '通信できませんでした。インターネット接続を確かめてください。'],
    ['Failed to fetch', '通信できませんでした。インターネット接続を確かめてください。'],
  ];

  for (const [needle, message] of known) {
    if (raw.toLowerCase().includes(needle.toLowerCase())) return message;
  }
  return `エラーが起きました：${raw}`;
}
