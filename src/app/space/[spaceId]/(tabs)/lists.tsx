import { WishBoard } from '@/components/lists/wish-board';
import { Screen } from '@/components/ui';

/** リストのタブ：やりたいこと（スペースのみんなで共有） */
export default function ListsTab() {
  return (
    <Screen>
      <WishBoard />
    </Screen>
  );
}
