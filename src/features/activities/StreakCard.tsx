import { Flame } from 'lucide-react';
import { Card } from '@/components/common/Card';
import type { LearningStats } from '@/services/activityService';

export function StreakCard({ stats }: { stats: LearningStats }) {
  const on = stats.current_streak > 0;
  return (
    <Card className="flex items-center gap-5 p-5">
      <span className={on ? 'rounded-2xl bg-orange-100 p-4 text-orange-600' : 'rounded-2xl bg-slate-100 p-4 text-slate-400'}><Flame className="h-8 w-8" aria-hidden /></span>
      <div>
        <p className="text-3xl font-bold text-slate-900">{stats.current_streak} <span className="text-lg font-medium text-slate-500">day{stats.current_streak === 1 ? '' : 's'} in a row</span></p>
        <p className="text-sm text-slate-500">{on ? 'Keep it going. Open a lesson tomorrow too.' : 'Open a lesson today to start a new streak.'}</p>
        <p className="mt-1 text-xs text-slate-400">Best streak: {stats.longest_streak} · Days active: {stats.active_days}</p>
      </div>
    </Card>
  );
}
