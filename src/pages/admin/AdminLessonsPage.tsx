import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { BookText, ChevronLeft, ChevronRight, Eye, Search } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { SlidePlayer } from '@/components/slides/SlidePlayer';
import type { SlideDraft } from '@/features/slide-editor/types';
import { useAsyncData } from '@/hooks/useAsyncData';
import { listClasses, listSubjects } from '@/services/adminService';
import { listPeople } from '@/services/peopleService';
import { countLessonsByStatus, listLessons, type Lesson } from '@/services/lessonService';
import { listSlides } from '@/services/slideService';
import { STATUS_LABEL, STATUS_TONE, type LessonStatus } from '@/utils/lessonStatus';
import { friendlyError } from '@/lib/errors';
import { formatDateTime } from '@/utils/format';

const PAGE_SIZE = 15;
async function loadRefs() {
  const [classes, subjects, teachers, counts] = await Promise.all([listClasses(), listSubjects(), listPeople('teacher'), countLessonsByStatus()]);
  return { classes, subjects, teachers, counts };
}

export default function AdminLessonsPage() {
  const refs = useAsyncData(loadRefs);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | LessonStatus>('');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<{ lesson: Lesson; slides: SlideDraft[] } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 300); return () => clearTimeout(t); }, [searchInput]);
  const load = useCallback(() => listLessons({ search, status, classId, subjectId, page, pageSize: PAGE_SIZE }), [search, status, classId, subjectId, page]);
  const { data, loading, error, reload } = useAsyncData(load);

  const r = refs.data;
  const cls = new Map((r?.classes ?? []).map((c) => [c.id, c.name]));
  const sub = new Map((r?.subjects ?? []).map((s) => [s.id, s.name]));
  const tch = new Map((r?.teachers ?? []).map((t) => [t.id, t.full_name]));
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  const open = async (lesson: Lesson) => {
    setOpening(lesson.id);
    try { setPreview({ lesson, slides: await listSlides(lesson.id) }); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setOpening(null); }
  };

  return (
    <>
      <PageHeader title="Lessons Overview" description="Every lesson in the school, published or not. This view is read-only: teachers manage their own lessons." />
      {r && (
        <div className="mb-5 grid gap-3 sm:grid-cols-4">
          {(Object.keys(STATUS_LABEL) as LessonStatus[]).map((s) => (
            <Card key={s} className="p-4"><p className="text-2xl font-bold text-slate-900">{r.counts[s]}</p><Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</Badge></Card>))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" aria-label="Search lessons" placeholder="Search by title" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm" /></div>
        <select aria-label="Filter by class" value={classId} onChange={(e) => { setClassId(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"><option value="">All classes</option>{r?.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label="Filter by subject" value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"><option value="">All subjects</option>{r?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value as '' | LessonStatus); setPage(1); }} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"><option value="">All except archived</option>{(Object.keys(STATUS_LABEL) as LessonStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
      </div>

      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : data && data.rows.length === 0 ? <EmptyState icon={BookText} title="No lessons found" description="Lessons appear here as teachers create them." />
        : data && (
          <>
            <Card className="overflow-x-auto"><table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Lesson</th><th className="hidden px-4 py-3 md:table-cell">Class · Subject</th><th className="hidden px-4 py-3 lg:table-cell">Teacher</th><th className="px-4 py-3">Status</th><th className="hidden px-4 py-3 lg:table-cell">Updated</th><th className="px-4 py-3 text-right">Preview</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{data.rows.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3"><p className="font-medium text-slate-900">{l.title}</p>{l.topic && <p className="text-slate-500">{l.topic}</p>}</td>
                  <td className="hidden px-4 py-3 text-slate-600 md:table-cell">{cls.get(l.class_id)} · {sub.get(l.subject_id)}</td>
                  <td className="hidden px-4 py-3 text-slate-600 lg:table-cell">{tch.get(l.teacher_id) ?? '—'}</td>
                  <td className="px-4 py-3"><Badge tone={STATUS_TONE[l.status]}>{STATUS_LABEL[l.status]}</Badge></td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">{formatDateTime(l.updated_at)}</td>
                  <td className="px-4 py-3 text-right"><Button variant="ghost" size="sm" loading={opening === l.id} aria-label={`Preview ${l.title}`} onClick={() => void open(l)}><Eye className="h-4 w-4" /></Button></td>
                </tr>))}</tbody></table></Card>
            <div className="mt-4 flex items-center justify-between text-sm text-slate-600"><span>{data.total} lesson{data.total === 1 ? '' : 's'}</span>
              <div className="flex items-center gap-2"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button><span>Page {page} of {totalPages}</span><Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button></div></div>
          </>
        )}

      {preview && <div className="fixed inset-0 z-50 bg-white" role="dialog" aria-modal="true" aria-label="Lesson preview">
        <SlidePlayer slides={preview.slides} heading={preview.lesson.title} subheading="Administrator preview (nothing is recorded)" onExit={() => setPreview(null)} /></div>}
    </>
  );
}
