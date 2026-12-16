import type { IconName } from './ui';
import { EmptyState, Screen } from './ui';

/** まだ作っていない機能の画面 */
export function ComingSoon({ icon, title, phase }: { icon: IconName; title: string; phase: number }) {
  return (
    <Screen>
      <EmptyState
        icon={icon}
        title={`${title}は準備中です`}
        message={`開発ロードマップのフェーズ${phase}で作ります。`}
      />
    </Screen>
  );
}
