import { useLocalSearchParams } from 'expo-router';

import { ChatView } from '@/components/talk/chat-view';

/** トーク画面（グループトーク・1 対 1 のトーク） */
export default function ChatScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  return <ChatView conversationId={conversationId} />;
}
