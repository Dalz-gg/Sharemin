import { FadeInView } from '@/components/motion';
import { SpaceSwitchList } from '@/components/space-switcher';
import { Screen } from '@/components/ui';
import { useSpace } from '@/lib/space-context';

/** スペースの切り替えだけの画面（ヘッダーの左上、スペースの名前から開く） */
export default function SwitchSpaceScreen() {
  const { spaceId } = useSpace();
  return (
    <Screen>
      <FadeInView index={0}>
        <SpaceSwitchList currentId={spaceId} />
      </FadeInView>
    </Screen>
  );
}
