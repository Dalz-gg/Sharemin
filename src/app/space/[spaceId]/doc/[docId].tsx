import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { DiaryEditor } from '@/components/documents/diary-editor';
import { NoteEditor } from '@/components/documents/note-editor';
import { NoteReader } from '@/components/documents/note-reader';
import { MoodBadge, MoodPicker } from '@/components/mood-mark';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Icon,
  Loading,
  Screen,
  SegmentedControl,
  TextField,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import {
  createDocument,
  deleteDocument,
  DocumentKinds,
  fetchDocument,
  findMyDiary,
  formatDateTime,
  formatDiaryDate,
  isDuplicateDiary,
  isMoodKey,
  Moods,
  todayKey,
  updateDocument,
  type Document,
  type DocumentKind,
  type MoodKey,
} from '@/lib/documents';
import { toMessage } from '@/lib/errors';
import type { Visibility } from '@/lib/lists';
import { joinMemoPresence, subscribeToMemo, type MemoPresence } from '@/lib/memos';
import { useSpace } from '@/lib/space-context';

const BODY_MAX = 20000;

function parseKind(value: string | undefined): DocumentKind {
  return value === 'note' || value === 'diary' ? value : 'memo';
}

/** メモ・ノート・日記を書く／読む画面（docId が 'new' なら新しく作る） */
export default function DocumentScreen() {
  const params = useLocalSearchParams<{ docId: string; kind?: string; date?: string }>();
  const isNew = params.docId === 'new';
  const userId = useUserId();
  const { spaceId, members, memberName } = useSpace();

  const [doc, setDoc] = useState<Document | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 入力中の値
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState<MoodKey | null>(null);
  const [diaryDate, setDiaryDate] = useState<string>(params.date || todayKey());
  const [pinned, setPinned] = useState(false);
  const [shareMood, setShareMood] = useState(true);
  // ノート：読む画面か、編集画面か
  const [noteEditing, setNoteEditing] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>(parseKind(params.kind) === 'diary' ? 'private' : 'space');
  // 新しい日記：選んだ日付の日記がもうあるとき、その日記
  const [sameDay, setSameDay] = useState<Document | null>(null);
  // ノートの共同編集：いま開いている人と、編集中にほかの人が保存したか
  const [coEditors, setCoEditors] = useState<MemoPresence[]>([]);
  const [remoteSavedBy, setRemoteSavedBy] = useState<string | null>(null);
  const presence = useRef<ReturnType<typeof joinMemoPresence> | null>(null);
  const editingRef = useRef(false);

  const noteId = doc?.kind === 'note' && doc.visibility === 'space' ? doc.id : null;
  useEffect(() => {
    if (!noteId || !userId) return;
    const joined = joinMemoPresence(`note:${noteId}`, userId, (people) =>
      setCoEditors(people.filter((p) => p.user_id !== userId)),
    );
    presence.current = joined;
    const stop = subscribeToMemo(
      noteId,
      (updated) => {
        const by = (updated.content as { last_by?: unknown } | null)?.last_by;
        if (by === userId) return;
        // 読んでいるときは、すぐ新しい内容に入れ替える。編集中は、保存するときにまとめる
        if (editingRef.current) setRemoteSavedBy(typeof by === 'string' ? by : '');
        else setDoc((current) => (current ? { ...current, ...updated } : current));
      },
      () => setDoc(null),
    );
    return () => {
      stop();
      joined.leave();
      presence.current = null;
    };
  }, [noteId, userId]);
  useEffect(() => {
    editingRef.current = noteEditing;
    presence.current?.setEditing(noteEditing);
  }, [noteEditing]);

  useEffect(() => {
    if (isNew) return;
    fetchDocument(params.docId)
      .then((loaded) => {
        setDoc(loaded);
        if (!loaded) return;
        setTitle(loaded.title);
        setBody(loaded.body);
        setMood(isMoodKey(loaded.mood) ? loaded.mood : null);
        if (loaded.diary_date) setDiaryDate(loaded.diary_date);
        setPinned(loaded.pinned);
        setShareMood(loaded.share_mood ?? true);
        setVisibility(loaded.visibility);
      })
      .catch((e) => setError(toMessage(e)))
      .finally(() => setLoading(false));
  }, [isNew, params.docId]);

  const kind: DocumentKind = doc?.kind ?? parseKind(params.kind);
  const info = DocumentKinds[kind];

  // 日記の日付を変えたら、その日の日記がもうないか調べる（1 人 1 日 1 件まで）
  const checkDate = kind === 'diary' && !loading ? diaryDate : null;
  useEffect(() => {
    if (!checkDate || !userId) return;
    let active = true;
    findMyDiary(spaceId, userId, checkDate)
      .then((found) => {
        if (active) setSameDay(found && found.id !== doc?.id ? found : null);
      })
      .catch(() => {
        if (active) setSameDay(null);
      });
    return () => {
      active = false;
    };
  }, [checkDate, spaceId, userId, doc?.id]);

  function openSameDay() {
    if (sameDay) router.replace({ pathname: '/space/[spaceId]/doc/[docId]', params: { spaceId, docId: sameDay.id } });
  }

  async function save() {
    setError(null);
    if (kind === 'note' && !title.trim()) return setError('ノートのタイトルを入力してください。');
    if (kind === 'memo' && !body.trim()) return setError('メモの内容を入力してください。');
    if (kind === 'diary' && sameDay) return setError('この日の日記はもう書いてあります。');
    setBusy('save');
    const values = {
      title: title.trim(),
      body: body.replace(/\s+$/, ''),
      visibility,
      ...(kind === 'diary' ? { mood, diary_date: diaryDate, share_mood: shareMood } : {}),
      ...(kind === 'memo' ? { pinned } : {}),
    };
    try {
      if (doc) await updateDocument(doc.id, values);
      else await createDocument(spaceId, kind, userId, values);
      router.back();
    } catch (e) {
      setBusy(null);
      if (kind === 'diary' && isDuplicateDiary(e)) {
        // ほかの端末で同じ日の日記を書いていたとき：その日記を案内する
        setSameDay(await findMyDiary(spaceId, userId, diaryDate).catch(() => null));
      }
      setError(toMessage(e));
    }
  }

  async function remove() {
    if (!doc) return;
    const name = kind === 'diary' ? `${formatDiaryDate(doc.diary_date ?? '')}の日記` : `この${info.label}`;
    if (!(await confirm(`${info.label}を削除`, `${name}を削除しますか？元に戻せません。`, '削除する'))) return;
    setBusy('delete');
    try {
      await deleteDocument(doc.id);
      router.back();
    } catch (e) {
      setError(toMessage(e));
      setBusy(null);
    }
  }

  if (loading) return <Loading />;
  if (!isNew && !doc) {
    return (
      <Screen>
        <ErrorText message={error} />
        <EmptyState icon="search-outline" title="見つかりません" message="削除されたか、非公開になった可能性があります。" />
      </Screen>
    );
  }

  const isOwner = members.some((m) => m.user_id === userId && m.role === 'owner');
  const isAuthor = isNew || doc?.created_by === userId;
  // ホワイトボードの付箋（メンバー全員に公開のメモ）は、だれでも書き換えられる
  // 「メンバー全員」に公開したノートも、メンバー全員で書き直せる（共同編集）
  const canEdit = isAuthor || ((doc?.kind === 'memo' || doc?.kind === 'note') && doc.visibility === 'space');
  const canDelete = doc !== null && (doc.created_by === userId || (isOwner && doc.visibility === 'space'));
  const screenTitle = isNew ? `新しい${info.label}` : canEdit ? `${info.label}を編集` : info.label;

  // 思い出アルバムノート
  // メモは共有メモの画面で開く
  if (kind === 'memo') {
    return <Redirect href={{ pathname: '/space/[spaceId]/memo/[memoId]', params: { spaceId, memoId: doc?.id ?? 'new' } }} />;
  }

  // 日記を書いた本人は、日記を書く画面で書き直す
  if (kind === 'diary' && isAuthor) {
    return <DiaryEditor doc={doc} date={doc?.diary_date ?? params.date ?? todayKey()} />;
  }

  if (kind === 'note') {
    // 新しいノート、または「編集」を押したときは編集画面
    if (canEdit && (isNew || noteEditing)) {
      return (
        <NoteEditor
          key={doc?.updated_at ?? 'new'}
          doc={doc}
          canDelete={canDelete}
          isAuthor={isAuthor}
          others={coEditors.filter((p) => p.editing).map((p) => memberName(p.user_id))}
          remoteSavedBy={remoteSavedBy === null ? null : remoteSavedBy ? memberName(remoteSavedBy) : 'ほかの人'}
          onSaved={(saved) => {
            setRemoteSavedBy(null);
            if (saved) setDoc(saved);
            setNoteEditing(false);
          }}
          onCancel={() => {
            setRemoteSavedBy(null);
            setNoteEditing(false);
          }}
        />
      );
    }
    // 開いたときは、まず読む画面
    return (
      <Screen>
        {doc && (
          <NoteReader
            doc={doc}
            author={memberName(doc.created_by)}
            onEdit={canEdit ? () => setNoteEditing(true) : undefined}
            social={doc.visibility === 'space'}
            editors={coEditors.filter((p) => p.editing).map((p) => memberName(p.user_id))}
          />
        )}
        <ErrorText message={error} />
        {canDelete && !canEdit && (
          <Button title="削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
        )}
        {doc && <HistoryCard doc={doc} memberName={memberName} />}
      </Screen>
    );
  }

  // 書いた本人以外は読むだけ
  if (!canEdit && doc) {
    return (
      <Screen>
        <Stack.Screen options={{ title: screenTitle }} />
        <ReadOnlyView doc={doc} author={memberName(doc.created_by)} />
        <ErrorText message={error} />
        {canDelete && (
          <Button title="削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
        )}
        <HistoryCard doc={doc} memberName={memberName} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: screenTitle }} />

      {kind === 'diary' && (
        <>
          <DateField
            label="日付"
            value={diaryDate}
            // 日記には日付が必要なので、消したときは今日に戻す
            onChange={(value) => setDiaryDate(value ?? todayKey())}
          />
          {sameDay && (
            <Card style={styles.notice}>
              <View style={styles.noticeRow}>
                <Icon name="information-circle-outline" size={18} color="primary" />
                <AppText style={styles.flex}>
                  {formatDiaryDate(diaryDate)}の日記はもう書いてあります。日記は 1 日 1 件までです。
                </AppText>
              </View>
              <Button title="その日記を開く" icon="open-outline" variant="secondary" compact onPress={openSameDay} />
            </Card>
          )}
          <View style={styles.field}>
            <AppText variant="label" color="textSecondary">
              {diaryDate === todayKey() ? '今日の気分' : 'この日の気分'}
            </AppText>
            <MoodPicker value={mood} onChange={setMood} />
          </View>
        </>
      )}

      <TextField
        label="タイトル（なくても大丈夫）"
        value={title}
        onChangeText={setTitle}
        placeholder={kind === 'diary' ? '例：みんなで鍋をした' : ''}
        maxLength={60}
      />

      <BodyField
        label="本文"
        value={body}
        onChange={setBody}
        placeholder={kind === 'diary' ? '今日はどんな一日でしたか？' : 'メモを書く…'}
        autoFocus={isNew}
      />

      {kind === 'diary' && visibility === 'private' && (
        <ShareMoodToggle value={shareMood} onChange={setShareMood} />
      )}

      {isAuthor && <View style={styles.field}>
        <AppText variant="label" color="textSecondary">
          公開範囲
        </AppText>
        <SegmentedControl<Visibility>
          value={visibility}
          onChange={setVisibility}
          options={[
            { value: 'space', label: 'メンバー全員', icon: 'people-outline' },
            { value: 'private', label: '自分だけ', icon: 'lock-closed-outline' },
          ]}
        />
        <AppText variant="small" color="textTertiary">
          {visibility === 'space'
            ? 'スペースのメンバー全員が読めます。書き直せるのはあなただけです。'
            : 'あなただけが読めます。あとから公開もできます。'}
        </AppText>
      </View>}

      <ErrorText message={error} />
      <Button
        title={isNew ? '保存する' : '変更を保存'}
        icon="checkmark"
        onPress={save}
        loading={busy === 'save'}
        disabled={kind === 'diary' && sameDay !== null}
      />
      {canDelete && (
        <Button title="削除" variant="danger" icon="trash-outline" onPress={remove} loading={busy === 'delete'} />
      )}
      {doc && <HistoryCard doc={doc} memberName={memberName} />}
    </Screen>
  );
}

/** 書いた分だけ高くなる本文の入力欄 */
function BodyField({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const [height, setHeight] = useState(180);
  return (
    <TextField
      label={label}
      hint={value.length > BODY_MAX * 0.9 ? `${value.length} / ${BODY_MAX} 文字` : undefined}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      multiline
      scrollEnabled={false}
      maxLength={BODY_MAX}
      autoFocus={autoFocus}
      onContentSizeChange={(e) => setHeight(Math.max(180, Math.ceil(e.nativeEvent.contentSize.height) + 2))}
      style={{ height }}
    />
  );
}

function ShareMoodToggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[
        styles.pin,
        {
          backgroundColor: value ? theme.primarySoft : theme.surface,
          borderColor: value ? theme.primary : theme.border,
        },
      ]}>
      <Icon name={value ? 'happy-outline' : 'eye-off-outline'} size={20} color={value ? 'primary' : 'textTertiary'} />
      <View style={styles.flex}>
        <AppText variant="heading" color={value ? 'primary' : 'text'}>
          気分だけはみんなに見せる
        </AppText>
        <AppText variant="small" color="textSecondary">
          {value
            ? '本文は自分だけのまま、気分のスタンプだけが「みんなの気分」に出ます。'
            : '気分も自分だけのひみつにします。'}
        </AppText>
      </View>
    </Pressable>
  );
}


/** ほかの人が書いたものを読む表示 */
function ReadOnlyView({ doc, author }: { doc: Document; author: string }) {
  return (
    <>
      {doc.kind === 'diary' && (
        <View style={styles.readHeader}>
          {doc.mood && <MoodBadge mood={doc.mood} size={48} />}
          <View style={styles.flex}>
            <AppText variant="label" color="textSecondary">
              {formatDiaryDate(doc.diary_date ?? '')}・{author}
            </AppText>
            {doc.mood && <AppText variant="heading">{Moods[doc.mood].label}</AppText>}
          </View>
        </View>
      )}
      {doc.title.trim() !== '' && <AppText variant="title">{doc.title}</AppText>}
      <Card>
        <AppText selectable>{doc.body || '（本文なし）'}</AppText>
      </Card>
      <View style={styles.noticeRow}>
        <Icon name="eye-outline" size={14} color="textTertiary" />
        <AppText variant="small" color="textTertiary">
          書き直せるのは、書いた {author} さんだけです。
        </AppText>
      </View>
    </>
  );
}

/** 作成者・更新の記録 */
function HistoryCard({ doc, memberName }: { doc: Document; memberName: (id: string) => string }) {
  const edited = doc.updated_at !== doc.created_at;
  const lastBy = (doc.content as { last_by?: unknown } | null)?.last_by;
  const lastByName = typeof lastBy === 'string' ? lastBy : null;
  return (
    <Card style={styles.history}>
      <View style={styles.historyLine}>
        <Icon name="person-outline" size={14} color="textTertiary" />
        <AppText variant="small" color="textSecondary">
          作成者：{memberName(doc.created_by)}・{formatDateTime(doc.created_at)}
        </AppText>
      </View>
      {edited && (
        <View style={styles.historyLine}>
          <Icon name="time-outline" size={14} color="textTertiary" />
          <AppText variant="small" color="textSecondary">
            更新：{lastByName ? `${memberName(lastByName)}・` : ''}
            {formatDateTime(doc.updated_at)}
          </AppText>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: Spacing.one + 2 },
  notice: { gap: Spacing.two },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
  },
  readHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  history: { gap: Spacing.one },
  historyLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
});
