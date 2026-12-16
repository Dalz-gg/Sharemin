import { EmptyState, Screen } from './ui';

/** まだ作っていない機能の画面 */
export function ComingSoon({ emoji, title, phase }: { emoji: string; title: string; phase: number }) {
  return (
    <Screen>
      <EmptyState
        emoji={emoji}
        title={`${title}は準備中です`}
        message={`開発ロードマップのフェーズ${phase}で作ります。`}
      />
    </Screen>
  );
}
