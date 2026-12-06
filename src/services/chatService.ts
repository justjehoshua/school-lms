import { supabase } from '@/lib/supabase';
import { rpc } from '@/services/rpc';

export type ChatRole = 'student' | 'teacher' | 'admin';
export interface ChatMessage { id: string; class_id: string; sender_id: string; sender_name: string; sender_role: ChatRole; body: string; created_at: string; deleted_at: string | null }
export interface ChatSettings { class_id: string; enabled: boolean; locked: boolean; slow_mode_seconds: number }
export interface ChatReport { id: string; message_id: string; reason: string | null; created_at: string; message_body: string; sender_name: string }
export interface ChatMute { student_id: string; student_name: string; muted_until: string }

export const CHAT_PAGE = 50;
const COLS = 'id, class_id, sender_id, sender_name, sender_role, body, created_at, deleted_at';
const check = (res: { error: unknown }) => { if (res.error) throw res.error; };

/** Newest messages first from the database, returned oldest-first for display. */
export async function listMessages(classId: string, before?: string): Promise<ChatMessage[]> {
  let q = supabase.from('chat_messages').select(COLS).eq('class_id', classId);
  if (before) q = q.lt('created_at', before);
  const res = await q.order('created_at', { ascending: false }).limit(CHAT_PAGE);
  check(res);
  return ((res.data ?? []) as ChatMessage[]).reverse();
}

export const postMessage = (classId: string, body: string) => rpc<string>('chat_post', { p_class: classId, p_body: body });
export const deleteMessage = (id: string, reason?: string) => rpc('chat_delete_message', { p_message: id, p_reason: reason ?? null });
export const reportMessage = (id: string, reason: string) => rpc('chat_report_message', { p_message: id, p_reason: reason });
export const resolveReport = (id: string) => rpc('chat_resolve_report', { p_report: id });
export const muteStudent = (classId: string, studentId: string, minutes: number, reason?: string) => rpc('chat_mute', { p_class: classId, p_student: studentId, p_minutes: minutes, p_reason: reason ?? null });
export const unmuteStudent = (classId: string, studentId: string) => rpc('chat_unmute', { p_class: classId, p_student: studentId });
export const saveChatSettings = (s: ChatSettings) => rpc('chat_set_settings', { p_class: s.class_id, p_enabled: s.enabled, p_locked: s.locked, p_slow: s.slow_mode_seconds });

export async function getChatSettings(classId: string): Promise<ChatSettings> {
  const res = await supabase.from('chat_settings').select('class_id, enabled, locked, slow_mode_seconds').eq('class_id', classId).maybeSingle();
  check(res);
  return (res.data as ChatSettings | null) ?? { class_id: classId, enabled: false, locked: false, slow_mode_seconds: 5 };
}

export async function getMyMute(classId: string, studentId: string): Promise<string | null> {
  const res = await supabase.from('chat_mutes').select('muted_until').eq('class_id', classId).eq('student_id', studentId).maybeSingle();
  check(res);
  const until = (res.data as { muted_until: string } | null)?.muted_until ?? null;
  return until && new Date(until) > new Date() ? until : null;
}

export async function listOpenReports(classId: string): Promise<ChatReport[]> {
  const res = await supabase.from('chat_reports').select('id, message_id, reason, created_at, chat_messages(body, sender_name)').eq('class_id', classId).eq('status', 'open').order('created_at');
  check(res);
  type M = { body: string; sender_name: string };
  type Row = { id: string; message_id: string; reason: string | null; created_at: string; chat_messages: M | M[] | null };
  return ((res.data ?? []) as Row[]).map((r) => {
    const m = Array.isArray(r.chat_messages) ? r.chat_messages[0] : r.chat_messages;
    return { id: r.id, message_id: r.message_id, reason: r.reason, created_at: r.created_at, message_body: m?.body ?? '', sender_name: m?.sender_name ?? 'Student' };
  });
}

export async function listActiveMutes(classId: string): Promise<ChatMute[]> {
  const res = await supabase.from('chat_mutes').select('student_id, muted_until').eq('class_id', classId).gt('muted_until', new Date().toISOString());
  check(res);
  const rows = (res.data ?? []) as { student_id: string; muted_until: string }[];
  if (rows.length === 0) return [];
  const names = await supabase.from('profiles').select('id, full_name').in('id', rows.map((r) => r.student_id));
  check(names);
  const byId = new Map(((names.data ?? []) as { id: string; full_name: string }[]).map((n) => [n.id, n.full_name]));
  return rows.map((r) => ({ ...r, student_name: byId.get(r.student_id) ?? 'Student' }));
}

/** Live updates. Returns a function that stops listening. */
export function subscribeToChat(classId: string, onInsert: (m: ChatMessage) => void, onUpdate: (m: ChatMessage) => void, onStatus: (status: string) => void) {
  const channel = supabase.channel(`chat:${classId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `class_id=eq.${classId}` }, (p) => onInsert(p.new as ChatMessage))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `class_id=eq.${classId}` }, (p) => onUpdate(p.new as ChatMessage))
    .subscribe((status) => onStatus(status));
  return () => { void supabase.removeChannel(channel); };
}

// ---- blocked words (administrator) ----
export async function listBlockedWords(): Promise<string[]> {
  const res = await supabase.from('chat_blocked_words').select('word').order('word');
  check(res);
  return ((res.data ?? []) as { word: string }[]).map((w) => w.word);
}
export async function addBlockedWord(schoolId: string, word: string) { check(await supabase.from('chat_blocked_words').insert({ school_id: schoolId, word })); }
export async function removeBlockedWord(word: string) { check(await supabase.from('chat_blocked_words').delete().eq('word', word)); }
