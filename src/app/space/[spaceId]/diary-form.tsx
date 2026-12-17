import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { DiaryEditor } from '@/components/documents/diary-editor';
import { EmptyState, ErrorText, Loading, Screen } from '@/components/ui';
import { fetchDocument, todayKey, type Document } from '@/lib/documents';
import { toMessage } from '@/lib/errors';

/** 日記を書く（docId があれば書き直す） */
export default function DiaryFormScreen() {
  const params = useLocalSearchParams<{ docId?: string; date?: string }>();
  const [doc, setDoc] = useState<Document | null>(null);
  const [loading, setLoading] = useState(Boolean(params.docId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.docId) return;
    fetchDocument(params.docId)
      .then(setDoc)
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [params.docId]);

  if (loading) return <Loading />;
  if (params.docId && !doc) {
    return (
      <Screen>
        <ErrorText message={error} />
        <EmptyState icon="search-outline" title="日記が見つかりません" message="削除された可能性があります。" />
      </Screen>
    );
  }
  return <DiaryEditor key={doc?.id ?? 'new'} doc={doc} date={params.date || doc?.diary_date || todayKey()} />;
}
