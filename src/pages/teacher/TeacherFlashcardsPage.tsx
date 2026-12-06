import { Link } from 'react-router-dom';
import { Layers, Pencil, Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { loadTeacherContext } from '@/features/schemes/useTeacherContext';
import { listDecks } from '@/services/flashcardService';

async function load() {
  const [ctx, decks] = await Promise.all([loadTeacherContext(), listDecks()]);
  return { ctx, decks };
}

export default function TeacherFlashcardsPage() {
  const { data, loading, error, reload } = useAsyncData(load);
  const add = <Link to="/teacher/flashcards/new"><Button><Plus className="h-4 w-4" aria-hidden /> New deck</Button></Link>;
  return (
    <>
      <PageHeader title="Flashcards" description="Build decks of terms and definitions for your classes to practise." actions={add} />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : data && data.decks.length === 0 ? <EmptyState icon={Layers} title="No decks yet" description="Create a deck, add cards, and publish it so students can study." action={add} />
        : data && (
          <Card className="divide-y divide-slate-100">{data.decks.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div><p className="font-medium text-slate-900">{d.title}</p>
                <p className="text-sm text-slate-500">{data.ctx.className.get(d.class_id)} · {data.ctx.subjectName.get(d.subject_id)} · {d.card_ids.length} card{d.card_ids.length === 1 ? '' : 's'}</p></div>
              <div className="flex items-center gap-3"><Badge tone={d.is_published ? 'green' : 'gray'}>{d.is_published ? 'Published' : 'Draft'}</Badge>
                <Link to={`/teacher/flashcards/${d.id}`} aria-label={`Edit ${d.title}`}><Button variant="ghost" size="sm"><Pencil className="h-4 w-4" /></Button></Link></div>
            </div>))}</Card>
        )}
    </>
  );
}
