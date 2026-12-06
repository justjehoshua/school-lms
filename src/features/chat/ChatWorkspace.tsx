import { useCallback } from 'react';
import { MessageCircleOff } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { getChatSettings, type ChatRole } from '@/services/chatService';
import { ChatRoom } from './ChatRoom';
import { ModerationPanel } from './ModerationPanel';

/** The chat plus moderation tools, used by teachers and administrators. */
export function ChatWorkspace({ classId, role, meId }: { classId: string; role: ChatRole; meId: string }) {
  const load = useCallback(() => getChatSettings(classId), [classId]);
  const { data, loading, error, reload } = useAsyncData(load);
  if (loading && !data) return <div className="flex justify-center py-16"><Spinner /></div>;
  if (error || !data) return <ErrorState message={error ?? 'Could not load the chat settings.'} onRetry={() => void reload()} />;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        {data.enabled
          ? <ChatRoom key={classId} classId={classId} role={role} meId={meId} locked={data.locked} />
          : <EmptyState icon={MessageCircleOff} title="The chat is switched off for this class" description="Turn it on in the settings. Students in the class will then be able to see it and post." />}
      </div>
      <ModerationPanel settings={data} onSettingsChanged={() => void reload()} />
    </div>
  );
}
