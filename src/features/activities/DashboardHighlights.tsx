import { Link } from 'react-router-dom';
import { Flame, Megaphone } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { useAsyncData } from '@/hooks/useAsyncData';
import { getMyStats } from '@/services/activityService';
import { listNotices } from '@/services/noticeService';

async function load() {
  const [stats, notices] = await Promise.all([getMyStats(), listNotices(1)]);
  return { stats, notice: notices[0] ?? null };
}

/** Small and optional: if it cannot load, the dashboard simply carries on without it. */
export function DashboardHighlights() {
  const { data } = useAsyncData(load);
  if (!data) return null;
  const { stats, notice } = data;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Link to="/student/activities" className="block rounded-xl"><Card className="flex h-full items-center gap-4 p-4 transition-shadow hover:shadow-md">
        <span className={stats.current_streak > 0 ? 'rounded-xl bg-orange-100 p-3 text-orange-600' : 'rounded-xl bg-slate-100 p-3 text-slate-400'}><Flame className="h-6 w-6" aria-hidden /></span>
        <div><p className="text-lg font-bold text-slate-900">{stats.current_streak} day streak</p><p className="text-sm text-slate-500">{stats.current_streak > 0 ? 'Keep it going!' : 'Open a lesson to start one'}</p></div></Card></Link>
      <Link to="/student/notices" className="block rounded-xl"><Card className="flex h-full items-center gap-4 p-4 transition-shadow hover:shadow-md">
        <span className="rounded-xl bg-brand-50 p-3 text-brand-700"><Megaphone className="h-6 w-6" aria-hidden /></span>
        <div className="min-w-0"><p className="text-sm font-semibold text-brand-700">Latest notice</p><p className="truncate font-semibold text-slate-900">{notice ? notice.title : 'Nothing new'}</p>{notice && <p className="truncate text-sm text-slate-500">{notice.author_name}</p>}</div></Card></Link>
    </div>
  );
}
