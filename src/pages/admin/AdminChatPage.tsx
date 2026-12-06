import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { SelectField } from '@/components/forms/SelectField';
import { ChatWorkspace } from '@/features/chat/ChatWorkspace';
import { BlockedWords } from '@/features/chat/BlockedWords';
import { useAuth } from '@/features/auth/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { listClasses } from '@/services/adminService';

export default function AdminChatPage() {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useAsyncData(listClasses);
  const [pick, setPick] = useState('');
  const classId = data?.some((c) => c.id === pick) ? pick : data?.[0]?.id ?? '';

  return (
    <>
      <PageHeader title="Class Chat" description="Oversee every class chat. You can read, remove messages and mute students, and you set the blocked words." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : !data || data.length === 0 ? <EmptyState icon={MessageCircle} title="No classes yet" description="Add a class first." />
        : (
          <div className="space-y-5">
            <Card className="max-w-sm p-4"><SelectField label="Class" value={classId} options={data.map((c) => ({ value: c.id, label: c.name }))} onChange={(e) => setPick(e.target.value)} /></Card>
            <ChatWorkspace key={classId} classId={classId} role="admin" meId={profile!.id} />
            <BlockedWords />
          </div>)}
    </>
  );
}
