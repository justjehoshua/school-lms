import { PageHeader } from '@/components/layout/PageHeader';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { NoticeManager } from '@/features/notices/NoticeManager';
import { useAuth } from '@/features/auth/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { loadTeacherContext } from '@/features/schemes/useTeacherContext';

export default function TeacherNoticesPage() {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useAsyncData(loadTeacherContext);
  const classes = data ? [...new Set(data.assignments.map((a) => a.class_id))].map((id) => ({ value: id, label: data.className.get(id) ?? 'Class' })) : [];
  return (
    <>
      <PageHeader title="Notice Board" description="Post reminders and news for the classes you teach." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : <NoticeManager classes={classes} allowSchoolWide={false} meId={profile!.id} isAdmin={false} />}
    </>
  );
}
