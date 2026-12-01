import { Fragment, useCallback, useState } from 'react';
import { BarChart3, ChevronDown, ChevronRight, Download } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { SelectField } from '@/components/forms/SelectField';
import { useAsyncData } from '@/hooks/useAsyncData';
import { loadTeacherContext, type TeacherContext } from '@/features/schemes/useTeacherContext';
import { loadClassProgress, progressKey, type ClassProgress } from '@/services/progressReportService';
import { downloadCsv } from '@/utils/csv';
import { formatDateTime } from '@/utils/format';
import { cn } from '@/lib/utils';

function summarize(d: ClassProgress, studentId: string) {
  let completed = 0; let started = 0; let last = '';
  for (const l of d.lessons) {
    const r = d.rows.get(progressKey(studentId, l.id));
    if (!r) continue;
    if (r.completed) completed++; else started++;
    if (r.last_opened_at > last) last = r.last_opened_at;
  }
  const total = d.lessons.length;
  return { completed, started, notStarted: total - completed - started, pct: total ? Math.round((completed / total) * 100) : 0, last };
}

function Bar({ pct, label }: { pct: number; label: string }) {
  return <div className="h-1.5 w-24 rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}><div className="h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} /></div>;
}

function Report({ ctx }: { ctx: TeacherContext }) {
  const classIds = [...new Set(ctx.assignments.map((a) => a.class_id))];
  const [classId, setClassId] = useState(classIds[0] ?? '');
  const subjectOptions = ctx.assignments.filter((a) => a.class_id === classId).map((a) => a.subject_id);
  const [subjectPick, setSubjectPick] = useState('');
  const subjectId = subjectOptions.includes(subjectPick) ? subjectPick : subjectOptions[0] ?? '';
  const [view, setView] = useState<'students' | 'lessons'>('students');
  const [open, setOpen] = useState<string | null>(null);

  const sessionId = ctx.currentSession?.id ?? null;
  const load = useCallback(() => (classId && subjectId ? loadClassProgress(classId, subjectId, sessionId) : Promise.resolve(null)), [classId, subjectId, sessionId]);
  const { data, loading, error, reload } = useAsyncData(load);

  const sums = data ? data.students.map((s) => ({ s, ...summarize(data, s.id) })) : [];
  const avgPct = sums.length ? Math.round(sums.reduce((n, x) => n + x.pct, 0) / sums.length) : 0;
  const exVals = data ? [...data.exerciseAvg.values()] : [];
  const exAvg = exVals.length ? Math.round(exVals.reduce((a, b) => a + b, 0) / exVals.length) : null;

  const exportCsv = () => {
    if (!data) return;
    const rows: (string | number)[][] = [['Name', 'Registration number', 'Lessons completed', 'In progress', 'Not started', 'Completion %', 'Exercise average %', 'Last activity']];
    sums.forEach((x) => rows.push([x.s.full_name, x.s.registration_number ?? '', x.completed, x.started, x.notStarted, x.pct, data.exerciseAvg.get(x.s.id) ?? '', x.last ? formatDateTime(x.last) : '']));
    downloadCsv(`progress-${ctx.className.get(classId) ?? 'class'}-${ctx.subjectName.get(subjectId) ?? 'subject'}.csv`.replace(/\s+/g, '-'), rows);
  };

  return (
    <div className="space-y-5">
      <Card className="grid gap-4 p-5 md:grid-cols-2">
        <SelectField label="Class" value={classId} options={classIds.map((id) => ({ value: id, label: ctx.className.get(id) ?? 'Class' }))} onChange={(e) => { setClassId(e.target.value); setSubjectPick(''); setOpen(null); }} />
        <SelectField label="Subject" value={subjectId} options={subjectOptions.map((id) => ({ value: id, label: ctx.subjectName.get(id) ?? 'Subject' }))} onChange={(e) => { setSubjectPick(e.target.value); setOpen(null); }} />
      </Card>

      {loading && !data ? <div className="flex justify-center py-12"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : !data ? null
        : data.students.length === 0 ? <EmptyState icon={BarChart3} title="No students in this class" description="Students appear here once your administrator places them in the class for the current session." />
        : data.lessons.length === 0 ? <EmptyState icon={BarChart3} title="No released lessons yet" description="Progress is tracked for lessons that students can open. Publish a lesson to start." />
        : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="p-5"><p className="text-2xl font-bold text-slate-900">{data.students.length}</p><p className="text-sm text-slate-500">Students</p></Card>
              <Card className="p-5"><p className="text-2xl font-bold text-slate-900">{avgPct}%</p><p className="text-sm text-slate-500">Average completion of {data.lessons.length} released lesson{data.lessons.length === 1 ? '' : 's'}</p></Card>
              <Card className="p-5"><p className="text-2xl font-bold text-slate-900">{exAvg === null ? '—' : `${exAvg}%`}</p><p className="text-sm text-slate-500">Average exercise score</p></Card>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1" role="tablist">
                {(['students', 'lessons'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn('rounded-md px-4 py-1.5 text-sm font-semibold', view === v ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600')}>{v === 'students' ? 'By student' : 'By lesson'}</button>)}
              </div>
              <Button variant="secondary" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden /> Download CSV</Button>
            </div>

            {view === 'students' ? (
              <Card className="overflow-x-auto"><table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Completed</th><th className="hidden px-4 py-3 sm:table-cell">In progress</th><th className="hidden px-4 py-3 md:table-cell">Exercises</th><th className="hidden px-4 py-3 lg:table-cell">Last activity</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{sums.map((x) => (
                  <Fragment key={x.s.id}>
                    <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(open === x.s.id ? null : x.s.id)}>
                      <td className="px-4 py-3"><button className="flex items-center gap-2 text-left font-medium text-slate-900" aria-expanded={open === x.s.id}>{open === x.s.id ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}{x.s.full_name}{!x.s.is_active && <Badge tone="gray">Deactivated</Badge>}</button></td>
                      <td className="px-4 py-3"><div className="flex items-center gap-3"><Bar pct={x.pct} label={`${x.s.full_name} completion`} /><span className="text-slate-600">{x.completed}/{data.lessons.length}</span></div></td>
                      <td className="hidden px-4 py-3 text-slate-600 sm:table-cell">{x.started}</td>
                      <td className="hidden px-4 py-3 text-slate-600 md:table-cell">{data.exerciseAvg.has(x.s.id) ? `${data.exerciseAvg.get(x.s.id)}%` : '—'}</td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-slate-500 lg:table-cell">{x.last ? formatDateTime(x.last) : 'Not started'}</td>
                    </tr>
                    {open === x.s.id && (
                      <tr className="bg-slate-50"><td colSpan={5} className="px-4 py-3"><ul className="grid gap-2 sm:grid-cols-2">{data.lessons.map((l) => {
                        const r = data.rows.get(progressKey(x.s.id, l.id));
                        return <li key={l.id} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2"><span className="truncate">{l.title}</span>
                          {r?.completed ? <Badge tone="green">Completed</Badge> : r ? <Badge tone="amber">Slide {r.last_slide_position + 1}</Badge> : <Badge tone="gray">Not started</Badge>}</li>;
                      })}</ul></td></tr>)}
                  </Fragment>))}</tbody></table></Card>
            ) : (
              <Card className="overflow-x-auto"><table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Lesson</th><th className="px-4 py-3">Opened</th><th className="px-4 py-3">Completed</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{data.lessons.map((l) => {
                  const opened = data.students.filter((s) => data.rows.has(progressKey(s.id, l.id))).length;
                  const done = data.students.filter((s) => data.rows.get(progressKey(s.id, l.id))?.completed).length;
                  const pct = Math.round((done / data.students.length) * 100);
                  return <tr key={l.id}><td className="px-4 py-3 font-medium text-slate-900">{l.week_number ? `Week ${l.week_number}: ` : ''}{l.title}</td><td className="px-4 py-3 text-slate-600">{opened} / {data.students.length}</td>
                    <td className="px-4 py-3"><div className="flex items-center gap-3"><Bar pct={pct} label={`${l.title} completion`} /><span className="text-slate-600">{done} ({pct}%)</span></div></td></tr>;
                })}</tbody></table></Card>
            )}
          </>
        )}
    </div>
  );
}

export default function StudentProgressPage() {
  const { data, loading, error, reload } = useAsyncData(loadTeacherContext);
  return (
    <>
      <PageHeader title="Student Progress" description="See who has opened and completed your lessons." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : data && data.assignments.length === 0 ? <EmptyState icon={BarChart3} title="No classes assigned yet" description="Ask your school administrator to assign you to a class and subject." />
        : data && <Report ctx={data} />}
    </>
  );
}
