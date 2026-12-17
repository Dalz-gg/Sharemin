import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { DiarySection } from '@/components/documents/diary-section';
import { MemoSection } from '@/components/documents/memo-section';
import { NoteSection } from '@/components/documents/note-section';
import { ErrorText, Screen, SegmentedControl } from '@/components/ui';
import {
  DocumentKindOrder,
  DocumentKinds,
  fetchDocuments,
  subscribeToSpaceDocuments,
  type Document,
  type DocumentKind,
} from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import { readPreference, writePreference } from '@/lib/preferences';
import { useSpace } from '@/lib/space-context';

function initialKind(): DocumentKind {
  const saved = readPreference('documentKind');
  return saved === 'note' || saved === 'diary' ? saved : 'memo';
}

/** ノートのタブ：メモ・ノート・日記 を切り替える */
export default function NotesTab() {
  const { spaceId } = useSpace();
  const [kind, setKind] = useState<DocumentKind>(initialKind);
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

  function changeKind(next: DocumentKind) {
    if (next === kind) return;
    setDocs(null);
    setKind(next);
    writePreference('documentKind', next);
  }

  const updateDocs = useCallback(
    (update: (current: Document[]) => Document[]) => setDocs((current) => update(current ?? [])),
    [],
  );

  return (
    // メモ（ホワイトボード）は、ボードの中で手書きやドラッグをするので、画面全体はスクロールさせない
    <Screen scroll={kind === 'note'}>
      <SegmentedControl<DocumentKind>
        value={kind}
        onChange={changeKind}
        options={DocumentKindOrder.map((value) => ({
          value,
          label: DocumentKinds[value].label,
          icon: DocumentKinds[value].icon,
        }))}
      />
      <ErrorText message={error} />

      {docs &&
        (kind === 'memo' ? (
          <MemoSection docs={docs} setDocs={updateDocs} onError={setError} reload={load} />
        ) : kind === 'note' ? (
          <NoteSection docs={docs} />
        ) : (
          <DiarySection docs={docs} reload={load} />
        ))}
    </Screen>
  );
}
