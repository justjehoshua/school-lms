import { PageHeader } from '@/components/layout/PageHeader';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { NoticeManager } from '@/features/notices/NoticeManager';
import { useAuth } from '@/features/auth/AuthContext';
import { useAsyncData } from '@/hooks/useAsyncData';
import { listClasses } from '@/services/adminService';

export default function AdminNoticesPage() {
  const { profile } = useAuth();
  const { data, loading, error, reload } = useAsyncData(listClasses);
  return (
    <>
      <PageHeader title="Notice Board" description="Post to the whole school or to one class. You can edit or remove any notice." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : <NoticeManager classes={(data ?? []).map((c) => ({ value: c.id, label: c.name }))} allowSchoolWide meId={profile!.id} isAdmin />}
    </>
  );
}
