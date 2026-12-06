import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { SelectField } from '@/components/forms/SelectField';
import { ChatWorkspace } from '@/features/chat/ChatWorkspace';
import { useAuth } from '@/features/auth/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { loadTeacherContext } from '@/features/schemes/useTeacherContext';

export default function TeacherChatPage() {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useAsyncData(loadTeacherContext);
  const classIds = data ? [...new Set(data.assignments.map((a) => a.class_id))] : [];
  const [pick, setPick] = useState('');
  const classId = classIds.includes(pick) ? pick : classIds[0] ?? '';

  return (
    <>
      <PageHeader title="Class Chat" description="Open a chat for your class, and keep it friendly. You can pause it, remove messages and mute students." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : !data || classIds.length === 0 ? <EmptyState icon={MessageCircle} title="No classes assigned yet" description="Ask your school administrator to assign you to a class." />
        : (
          <div className="space-y-5">
            <Card className="max-w-sm p-4"><SelectField label="Class" value={classId} options={classIds.map((id) => ({ value: id, label: data.className.get(id) ?? 'Class' }))} onChange={(e) => setPick(e.target.value)} /></Card>
            <ChatWorkspace key={classId} classId={classId} role="teacher" meId={profile!.id} />
          </div>)}
    </>
  );
}
