import { Megaphone } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { NoticeCard } from '@/features/notices/NoticeCard';
import { useAsyncData } from '@/hooks/useAsyncData';
import { listNotices } from '@/services/noticeService';

export default function StudentNoticesPage() {
  const { data, loading, error, reload } = useAsyncData(listNotices);
  return (
    <>
      <PageHeader title="Notice Board" description="News and reminders from your teachers and school." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : data && data.length === 0 ? <EmptyState icon={Megaphone} title="No notices right now" description="When a teacher or the school posts something, you will see it here." />
        : <div className="space-y-4">{data?.map((n) => <NoticeCard key={n.id} notice={n} audience={n.class_id ? 'Your class' : 'Whole school'} />)}</div>}
    </>
  );
}
