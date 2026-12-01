import { supabase } from '@/lib/supabase';

export interface PStudent { id: string; full_name: string; registration_number: string | null; is_active: boolean }
export interface PLesson { id: string; title: string; week_number: number | null }
export interface PRow { student_id: string; lesson_id: string; last_slide_position: number; completed: boolean; completed_at: string | null; last_opened_at: string }
export interface ClassProgress { students: PStudent[]; lessons: PLesson[]; rows: Map<string, PRow>; exerciseAvg: Map<string, number> }

export const progressKey = (studentId: string, lessonId: string) => `${studentId}:${lessonId}`;
const check = (res: { error: unknown }) => { if (res.error) throw res.error; };

/** Only lessons students can actually open count towards progress. */
function isReleased(l: { status: string; publish_at: string | null; available_until: string | null }): boolean {
  const now = Date.now();
  if (l.status !== 'published' && l.status !== 'scheduled') return false;
  if (l.status === 'scheduled' && !l.publish_at) return false;
  if (l.publish_at && new Date(l.publish_at).getTime() > now) return false;
  if (l.available_until && new Date(l.available_until).getTime() <= now) return false;
  return true;
}

export async function loadClassProgress(classId: string, subjectId: string, sessionId: string | null): Promise<ClassProgress> {
  let enr = supabase.from('enrollments').select('student_id').eq('class_id', classId);
  if (sessionId) enr = enr.eq('session_id', sessionId);
  const [enrRes, lessonRes] = await Promise.all([
    enr,
    supabase.from('lessons').select('id, title, week_number, status, publish_at, available_until').eq('class_id', classId).eq('subject_id', subjectId).order('week_number', { nullsFirst: false }).order('created_at'),
  ]);
  check(enrRes); check(lessonRes);

  const studentIds = ((enrRes.data ?? []) as { student_id: string }[]).map((e) => e.student_id);
  type L = PLesson & { status: string; publish_at: string | null; available_until: string | null };
  const lessons = ((lessonRes.data ?? []) as L[]).filter(isReleased).map(({ id, title, week_number }) => ({ id, title, week_number }));
  const out: ClassProgress = { students: [], lessons, rows: new Map(), exerciseAvg: new Map() };
  if (studentIds.length === 0) return out;

  const profRes = await supabase.from('profiles').select('id, full_name, registration_number, is_active').in('id', studentIds).order('full_name');
  check(profRes);
  out.students = (profRes.data ?? []) as PStudent[];
  if (lessons.length === 0) return out;

  const lessonIds = lessons.map((l) => l.id);
  const [progRes, exRes] = await Promise.all([
    supabase.from('student_progress').select('student_id, lesson_id, last_slide_position, completed, completed_at, last_opened_at').in('lesson_id', lessonIds).in('student_id', studentIds),
    supabase.from('exercises').select('id').in('lesson_id', lessonIds),
  ]);
  check(progRes); check(exRes);
  ((progRes.data ?? []) as PRow[]).forEach((r) => out.rows.set(progressKey(r.student_id, r.lesson_id), r));

  const exIds = ((exRes.data ?? []) as { id: string }[]).map((e) => e.id);
  if (exIds.length) {
    const subRes = await supabase.from('exercise_submissions').select('student_id, status, exercise_results(score, max_score)').in('exercise_id', exIds);
    check(subRes);
    type R = { score: number; max_score: number };
    type S = { student_id: string; status: string; exercise_results: R | R[] | null };
    const totals = new Map<string, { score: number; max: number }>();
    ((subRes.data ?? []) as S[]).forEach((s) => {
      const r = Array.isArray(s.exercise_results) ? s.exercise_results[0] : s.exercise_results;
      if (s.status !== 'marked' || !r || !Number(r.max_score)) return;
      const t = totals.get(s.student_id) ?? { score: 0, max: 0 };
      totals.set(s.student_id, { score: t.score + Number(r.score), max: t.max + Number(r.max_score) });
    });
    totals.forEach((t, id) => out.exerciseAvg.set(id, Math.round((t.score / t.max) * 100)));
  }
  return out;
}
