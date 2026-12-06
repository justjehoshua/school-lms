import { Card } from '@/components/common/Card';
import { BADGES, isEarned, progressTo } from './badges';
import type { LearningStats } from '@/services/activityService';
import { cn } from '@/lib/utils';

export function BadgeGrid({ stats }: { stats: LearningStats }) {
  const earned = BADGES.filter((b) => isEarned(b, stats)).length;
  return (
    <section aria-labelledby="badges-h">
      <h2 id="badges-h" className="mb-3 text-lg font-semibold text-slate-900">Badges <span className="text-sm font-medium text-slate-500">{earned} of {BADGES.length} earned</span></h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {BADGES.map((b) => {
          const got = isEarned(b, stats); const Icon = b.icon;
          return (
            <Card key={b.id} className={cn('flex items-center gap-4 p-4', !got && 'bg-slate-50')}>
              <span className={cn('rounded-xl p-3', got ? 'bg-amber-100 text-amber-600' : 'bg-slate-200 text-slate-400')}><Icon className="h-6 w-6" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className={cn('font-semibold', got ? 'text-slate-900' : 'text-slate-500')}>{b.name}{got && <span className="sr-only"> (earned)</span>}</p>
                <p className="text-sm text-slate-500">{b.description}</p>
                {!got && <div className="mt-2 h-1.5 rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressTo(b, stats)} aria-label={`${b.name} progress`}><div className="h-full rounded-full bg-brand-600" style={{ width: `${progressTo(b, stats)}%` }} /></div>}
              </div>
            </Card>);
        })}
      </div>
    </section>
  );
}
