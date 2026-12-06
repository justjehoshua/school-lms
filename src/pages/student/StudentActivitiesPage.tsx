import { Link } from 'react-router-dom';
import { CalendarClock, Layers, ListChecks, Megaphone, MessageCircle, type LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { StreakCard } from '@/features/activities/StreakCard';
import { BadgeGrid } from '@/features/activities/BadgeGrid';
import { nextBadge, progressTo } from '@/features/activities/badges';
import { useAsyncData } from '@/hooks/useAsyncData';
import { getMyStats } from '@/services/activityService';

const LINKS: { to: string; label: string; text: string; icon: LucideIcon }[] = [
  { to: '/student/exercises', label: 'Exercises', text: 'Test what you know', icon: ListChecks },
  { to: '/student/flashcards', label: 'Flashcards', text: 'Practise key ideas', icon: Layers },
  { to: '/student/chat', label: 'Class Chat', text: 'Talk with your class', icon: MessageCircle },
  { to: '/student/notices', label: 'Notice Board', text: 'News and reminders', icon: Megaphone },
  { to: '/student/upcoming', label: 'Upcoming Topics', text: 'See what is next', icon: CalendarClock },
];

export default function StudentActivitiesPage() {
  const { data, loading, error, reload } = useAsyncData(getMyStats);
  const next = data ? nextBadge(data) : undefined;
  return (
    <>
      <PageHeader title="Activities" description="Build a learning streak, earn badges and join in." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : data && (
          <div className="space-y-8">
            <div className="grid gap-4 lg:grid-cols-2">
              <StreakCard stats={data} />
              <Card className="p-5"><p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Next badge</p>
                {next ? <><p className="mt-1 text-xl font-bold text-slate-900">{next.name}</p><p className="text-sm text-slate-500">{next.description}. You are {progressTo(next, data)}% of the way there.</p></>
                  : <p className="mt-1 text-xl font-bold text-slate-900">You have earned every badge. Brilliant!</p>}</Card>
            </div>
            <BadgeGrid stats={data} />
            <section aria-labelledby="more-h"><h2 id="more-h" className="mb-3 text-lg font-semibold text-slate-900">Things to do</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{LINKS.map(({ to, label, text, icon: Icon }) => (
                <Link key={to} to={to} className="block rounded-xl"><Card className="h-full p-4 transition-shadow hover:shadow-md"><Icon className="h-6 w-6 text-brand-700" aria-hidden /><p className="mt-2 font-semibold text-slate-900">{label}</p><p className="text-sm text-slate-500">{text}</p></Card></Link>))}</div></section>
          </div>)}
    </>
  );
}
