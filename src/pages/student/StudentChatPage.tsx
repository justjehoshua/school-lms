import { useCallback } from 'react';
import { MessageCircleOff, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { ChatRoom } from '@/features/chat/ChatRoom';
import { useAuth } from '@/features/auth/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { getChatSettings } from '@/services/chatService';
import { loadStudentData } from '@/features/student/studentData';

export default function StudentChatPage() {
  const { profile } = useAuth();
  const load = useCallback(async () => {
    const d = await loadStudentData();
    return { classId: d.classId, className: d.className, settings: d.classId ? await getChatSettings(d.classId) : null };
  }, []);
  const { data, loading, error, reload } = useAsyncData(load);

  return (
    <>
      <PageHeader title="Class Chat" description={data?.className ? `Talk with your classmates in ${data.className}.` : 'Talk with your classmates.'} />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : !data?.classId ? <EmptyState icon={MessageCircleOff} title="You are not in a class yet" description="Ask your school administrator to add you to your class." />
        : !data.settings?.enabled ? <EmptyState icon={MessageCircleOff} title="Your class chat is not open yet" description="Your teacher will open it when it is ready." />
        : (
          <div className="space-y-4">
            <p className="flex items-start gap-2 rounded-lg bg-brand-50 p-3 text-sm text-brand-900"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              Be kind and respectful. Do not share links, email addresses or phone numbers. Your teachers can read this chat and remove messages.</p>
            <ChatRoom classId={data.classId} role="student" meId={profile!.id} locked={data.settings.locked} />
          </div>)}
    </>
  );
}
