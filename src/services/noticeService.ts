import { supabase } from '@/lib/supabase';

export interface Notice {
  id: string; class_id: string | null; author_id: string; author_name: string; title: string; body: string;
  pinned: boolean; expires_at: string | null; created_at: string;
}
export interface NoticeInput { class_id: string | null; title: string; body: string; pinned: boolean; expires_at: string | null }

const COLS = 'id, class_id, author_id, author_name, title, body, pinned, expires_at, created_at';
const check = (res: { error: unknown }) => { if (res.error) throw res.error; };

/** The database returns only the notices this person is allowed to see. */
export async function listNotices(limit = 50): Promise<Notice[]> {
  const res = await supabase.from('announcements').select(COLS).order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(limit);
  check(res);
  return (res.data ?? []) as Notice[];
}

export async function saveNotice(schoolId: string, id: string | null, v: NoticeInput) {
  check(id
    ? await supabase.from('announcements').update({ title: v.title.trim(), body: v.body.trim(), pinned: v.pinned, expires_at: v.expires_at }).eq('id', id)
    : await supabase.from('announcements').insert({ school_id: schoolId, class_id: v.class_id, title: v.title.trim(), body: v.body.trim(), pinned: v.pinned, expires_at: v.expires_at }));
}
export async function deleteNotice(id: string) { check(await supabase.from('announcements').delete().eq('id', id)); }
