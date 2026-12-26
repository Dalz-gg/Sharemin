import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { MemoSection } from '@/components/documents/memo-section';
import { NoteSection } from '@/components/documents/note-section';
import { ErrorText, Screen, SegmentedControl } from '@/components/ui';
import { DocumentKinds, fetchDocuments, subscribeToSpaceDocuments, type Document } from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { readPreference, writePreference } from '@/lib/preferences';
import { useSpace } from '@/lib/space-context';

/** ノートのタブに並べる種類（日記はタブからは外した） */
type TabKind = 'memo' | 'note';
const TabKinds: TabKind[] = ['memo', 'note'];

function initialKind(): TabKind {
  return readPreference('documentKind') === 'note' ? 'note' : 'memo';
}

/** ノートのタブ：メモ・ノート を切り替える */
export default function NotesTab() {
  const { spaceId } = useSpace();
  const [kind, setKind] = useState<TabKind>(initialKind);
  const [docs, setDocs] = useState<Document[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setDocs(await fetchDocuments(spaceId, kind));
    } catch (e) {
      setError(toMessage(e));
    }
  }, [spaceId, kind]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 友達が書いたり消したりしたら、すぐ読み直す
  useEffect(() => subscribeToSpaceDocuments(spaceId, load), [spaceId, load]);

  function changeKind(next: TabKind) {
    if (next === kind) return;
    setDocs(null);
    setKind(next);
    writePreference('documentKind', next);
  }

  return (
    // メモは、その中でスクロールする（右下の浮かぶボタンを画面に固定するため）
    <Screen scroll={kind === 'note'}>
      <SegmentedControl<TabKind>
        value={kind}
        onChange={changeKind}
        options={TabKinds.map((value) => ({
          value,
          label: DocumentKinds[value].label,
          icon: DocumentKinds[value].icon,
        }))}
      />
      <ErrorText message={error} />

      {docs && (kind === 'memo' ? <MemoSection docs={docs} /> : <NoteSection docs={docs} />)}
    </Screen>
  );
}
