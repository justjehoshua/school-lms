import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { listDecks, listMyCardProgress } from '@/services/flashcardService';
import { listSubjects } from '@/services/adminService';

async function load() {
  const [decks, progress, subjects] = await Promise.all([listDecks(), listMyCardProgress(), listSubjects()]);
  return { decks, progress, subjects };
}

export default function StudentFlashcardsPage() {
  const { data, loading, error, reload } = useAsyncData(load);
  return (
    <>
      <PageHeader title="Flashcards" description="Flip through cards to remember the key ideas from your lessons." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : data && data.decks.length === 0 ? <EmptyState icon={Layers} title="No flashcard decks yet" description="When your teacher publishes a deck, you will find it here." />
        : data && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.decks.map((d) => {
            const total = d.card_ids.length;
            const known = d.card_ids.filter((id) => data.progress.get(id)).length;
            const pct = total ? Math.round((known / total) * 100) : 0;
            return (
              <Link key={d.id} to={`/student/flashcards/${d.id}`} className="block rounded-xl"><Card className="h-full p-5 transition-shadow hover:shadow-md">
                <span className="rounded-lg bg-brand-50 p-2.5 text-brand-700 inline-block"><Layers className="h-5 w-5" aria-hidden /></span>
                <h2 className="mt-3 text-lg font-semibold text-slate-900">{d.title}</h2>
                <p className="text-sm text-slate-500">{data.subjects.find((s) => s.id === d.subject_id)?.name} · {total} card{total === 1 ? '' : 's'}</p>
                {d.description && <p className="mt-1 text-sm text-slate-600">{d.description}</p>}
                <div className="mt-4 h-1.5 rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${d.title} cards known`}><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                <p className="mt-2 text-sm text-slate-600">{known} of {total} known</p>
              </Card></Link>);
          })}</div>
        )}
    </>
  );
}
