import { useState } from 'react';

import { TodoBoard } from '@/components/lists/todo-board';
import { WishBoard } from '@/components/lists/wish-board';
import { Screen, SegmentedControl } from '@/components/ui';
import type { ListTab } from '@/lib/lists';
import { readPreference, writePreference } from '@/lib/preferences';

function initialTab(): ListTab {
  return readPreference('listTab') === 'todo' ? 'todo' : 'wish';
}

/** リストのタブ：やりたいこと（みんなで共有）と TODO（メンバーそれぞれ）を切り替える */
export default function ListsTab() {
  const [tab, setTab] = useState<ListTab>(initialTab);

  function changeTab(next: ListTab) {
    setTab(next);
    writePreference('listTab', next);
  }

  return (
    <Screen>
      <SegmentedControl<ListTab>
        value={tab}
        onChange={changeTab}
        options={[
          { value: 'wish', label: 'やりたいこと', icon: 'sparkles-outline' },
          { value: 'todo', label: 'TODO', icon: 'checkmark-done-outline' },
        ]}
      />
      {tab === 'wish' ? <WishBoard /> : <TodoBoard />}
    </Screen>
  );
}
