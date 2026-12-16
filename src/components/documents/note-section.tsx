import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState, Icon, IconBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { DocumentKinds, firstLine, formatUpdated, type Document } from '@/lib/documents';
import { useSpace } from '@/lib/space-context';

/** ノート：タイトルつきの長い文書の一覧 */
export function NoteSection({ docs }: { docs: Document[] }) {
  const { spaceId } = useSpace();
  const openNew = () =>
    router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: 'new', kind: 'note' } });

  if (docs.length === 0) {
    return (
      <EmptyState
        icon={DocumentKinds.note.icon}
        title="ノートを書こう"
        message={DocumentKinds.note.empty}
        action={<Button title="ノートを書く" icon="create-outline" onPress={openNew} />}
      />
    );
  }

  return (
    <>
      <Button title="新しいノート" icon="create-outline" variant="secondary" onPress={openNew} />
      <View style={styles.list}>
        {docs.map((doc) => (
          <NoteCard key={doc.id} note={doc} />
        ))}
      </View>
    </>
  );
}

function NoteCard({ note }: { note: Document }) {
  const { spaceId, memberName } = useSpace();
  const preview = firstLine(note.body);
  return (
    <Card
      onPress={() => router.push({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: note.id } })}>
      <View style={styles.row}>
        <IconBadge name="document-text-outline" size={40} />
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <AppText variant="heading" numberOfLines={1} style={styles.flexShrink}>
              {note.title}
            </AppText>
            {note.visibility === 'private' && <Icon name="lock-closed-outline" size={14} color="textTertiary" />}
          </View>
          {preview !== '' && (
            <AppText color="textSecondary" numberOfLines={1}>
              {preview}
            </AppText>
          )}
          <AppText variant="small" color="textTertiary" numberOfLines={1}>
            {memberName(note.created_by)}・{formatUpdated(note.updated_at)}に更新
          </AppText>
        </View>
        <Icon name="chevron-forward" size={18} color="textTertiary" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1, gap: Spacing.half },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  flexShrink: { flexShrink: 1 },
});
