import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Flag, MoreHorizontal, Send, Trash2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Spinner } from '@/components/common/Spinner';
import { CHAT_PAGE, deleteMessage, getMyMute, listMessages, muteStudent, postMessage, reportMessage, subscribeToChat, type ChatMessage, type ChatRole } from '@/services/chatService';
import { friendlyError } from '@/lib/errors';
import { cn } from '@/lib/utils';

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayLabel = (iso: string) => {
  const d = new Date(iso); const today = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  return same(d, today) ? 'Today' : same(d, yesterday) ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
};

export function ChatRoom({ classId, role, meId, locked }: { classId: string; role: ChatRole; meId: string; locked: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [live, setLive] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [mutedUntil, setMutedUntil] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const isMod = role !== 'student';

  const merge = useCallback((incoming: ChatMessage[]) => setMessages((prev) => {
    const map = new Map(prev.map((m) => [m.id, m]));
    incoming.forEach((m) => map.set(m.id, m));
    return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
  }), []);

  useEffect(() => {
    let active = true;
    setMessages([]); setLoading(true); setLoadError(null);
    const refetch = async () => {
      try { const rows = await listMessages(classId); if (!active) return; merge(rows); setHasMore(rows.length >= CHAT_PAGE); setLoadError(null); }
      catch (e) { if (active) setLoadError(friendlyError(e)); }
      finally { if (active) setLoading(false); }
    };
    const stop = subscribeToChat(classId, (m) => merge([m]), (m) => merge([m]), (status) => {
      if (!active) return;
      if (status === 'SUBSCRIBED') { setLive('live'); void refetch(); }
      else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setLive('offline');
    });
    void refetch();
    return () => { active = false; stop(); };
  }, [classId, merge]);

  useEffect(() => {
    if (role !== 'student') return;
    getMyMute(classId, meId).then(setMutedUntil).catch(() => setMutedUntil(null));
  }, [classId, meId, role, sendError]);

  useEffect(() => { if (stick.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [messages]);

  const onScroll = () => {
    const el = listRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const loadEarlier = async () => {
    const oldest = messages[0];
    if (!oldest) return;
    try { const rows = await listMessages(classId, oldest.created_at); stick.current = false; merge(rows); setHasMore(rows.length >= CHAT_PAGE); }
    catch (e) { toast.error(friendlyError(e)); }
  };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true); setSendError(null);
    try {
      await postMessage(classId, body);
      setText(''); stick.current = true;
      void listMessages(classId).then(merge).catch(() => undefined); // in case live updates are down
    } catch (e) { setSendError(friendlyError(e)); }
    finally { setSending(false); }
  };

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setBusy(false); }
  };

  const muted = !!mutedUntil && new Date(mutedUntil) > new Date();
  const paused = locked && role === 'student';
  const cannotType = role === 'admin' || paused || muted;
  let lastDay = '';

  return (
    <Card className="flex h-[70vh] min-h-[420px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 text-sm">
        <span className="font-semibold text-slate-900">Class chat</span>
        <span className={cn('flex items-center gap-1.5 text-xs', live === 'live' ? 'text-emerald-700' : 'text-slate-500')}>
          {live === 'live' ? <Wifi className="h-3.5 w-3.5" aria-hidden /> : <WifiOff className="h-3.5 w-3.5" aria-hidden />}{live === 'live' ? 'Live' : live === 'connecting' ? 'Connecting…' : 'Reconnecting…'}</span>
      </div>

      <div ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-label="Chat messages" className="flex-1 space-y-1 overflow-y-auto bg-slate-50 px-4 py-3">
        {loading && messages.length === 0 ? <div className="flex justify-center py-10"><Spinner label="Loading messages" /></div>
          : loadError ? <p role="alert" className="py-6 text-center text-sm text-red-700">{loadError}</p>
          : <>
            {hasMore && <div className="flex justify-center pb-2"><Button variant="ghost" size="sm" onClick={() => void loadEarlier()}>Load earlier messages</Button></div>}
            {messages.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No messages yet. Say hello!</p>}
            {messages.map((m) => {
              const mine = m.sender_id === meId;
              const deleted = !!m.deleted_at;
              const day = dayLabel(m.created_at);
              const showDay = day !== lastDay; lastDay = day;
              const canDelete = !deleted && (mine || isMod);
              const canReport = !deleted && role === 'student' && !mine;
              const canMute = !deleted && isMod && m.sender_role === 'student';
              return (
                <div key={m.id}>
                  {showDay && <p className="my-3 text-center text-xs font-medium text-slate-400">{day}</p>}
                  <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                    <div className={cn('group relative max-w-[85%] rounded-2xl px-3.5 py-2 text-sm', mine ? 'bg-brand-700 text-white' : 'bg-white text-slate-800 shadow-card')}>
                      <p className={cn('mb-0.5 flex items-center gap-2 text-xs font-semibold', mine ? 'text-brand-100' : 'text-slate-500')}>
                        {m.sender_name}{m.sender_role !== 'student' && <Badge tone="blue">{m.sender_role === 'teacher' ? 'Teacher' : 'Admin'}</Badge>}<span className="font-normal opacity-80">{time(m.created_at)}</span></p>
                      {deleted ? <p className="italic opacity-70">This message was removed.</p> : <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                      {(canDelete || canReport || canMute) && (
                        <div className="absolute -right-1 -top-2">
                          <button aria-label="Message options" aria-expanded={menuFor === m.id} onClick={() => setMenuFor(menuFor === m.id ? null : m.id)} className="rounded-full bg-white p-1 text-slate-500 shadow ring-1 ring-slate-200 opacity-70 hover:opacity-100 focus:opacity-100"><MoreHorizontal className="h-3.5 w-3.5" /></button>
                          {menuFor === m.id && (
                            <div className={cn('absolute z-10 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 text-slate-700 shadow-lg', mine ? 'right-0' : 'left-0')}>
                              {canReport && <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-slate-100" onClick={() => { setReporting(m); setMenuFor(null); }}><Flag className="h-4 w-4" aria-hidden /> Report</button>}
                              {canDelete && <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-red-700 hover:bg-red-50" onClick={() => { setDeleting(m); setMenuFor(null); }}><Trash2 className="h-4 w-4" aria-hidden /> Remove</button>}
                              {canMute && [[10, '10 minutes'], [60, '1 hour'], [1440, '1 day']].map(([mins, label]) => (
                                <button key={mins} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-slate-100" onClick={() => { setMenuFor(null); void run(() => muteStudent(classId, m.sender_id, Number(mins)), `${m.sender_name} muted for ${label}`); }}><VolumeX className="h-4 w-4" aria-hidden /> Mute {label}</button>))}
                            </div>)}
                        </div>)}
                    </div>
                  </div>
                </div>
              );
            })}
          </>}
      </div>

      <div className="border-t border-slate-200 bg-white p-3">
        {role === 'admin' ? <p className="text-center text-sm text-slate-500">You are viewing as an administrator. You can remove messages and mute students, but not post.</p>
          : paused ? <p className="text-center text-sm text-amber-700">Your teacher has paused the chat for now.</p>
          : muted ? <p className="text-center text-sm text-amber-700">You cannot send messages until {time(mutedUntil!)}.</p>
          : (
            <>
              {sendError && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{sendError}</p>}
              <div className="flex items-end gap-2">
                <textarea aria-label="Type a message" rows={1} maxLength={500} value={text} disabled={cannotType} placeholder="Write a message…"
                  onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
                  className="max-h-28 min-h-[44px] flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                <Button onClick={() => void send()} loading={sending} disabled={!text.trim()} aria-label="Send message" className="h-11"><Send className="h-4 w-4" aria-hidden /></Button>
              </div>
              <p className="mt-1 text-right text-xs text-slate-400">{text.length} / 500</p>
            </>)}
      </div>

      <Modal open={!!reporting} title="Report this message" onClose={() => setReporting(null)}>
        <p className="mb-3 text-sm text-slate-600">Your teacher will look at it. Reports are private.</p>
        <textarea aria-label="What is wrong? (optional)" rows={3} maxLength={300} value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="What is wrong? (optional)" className="w-full rounded-lg border border-slate-300 p-3 text-sm" />
        <div className="mt-4 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setReporting(null)}>Cancel</Button>
          <Button loading={busy} onClick={() => { const m = reporting; if (m) void run(() => reportMessage(m.id, reportReason), 'Reported. Thank you.').then(() => { setReporting(null); setReportReason(''); }); }}>Send report</Button>
        </div>
      </Modal>
      <ConfirmDialog open={!!deleting} title="Remove this message?" confirmLabel="Remove" loading={busy}
        message={deleting?.sender_id === meId ? 'It will be replaced by "This message was removed."' : 'It will be replaced by "This message was removed." A private copy is kept for the school.'}
        onConfirm={() => { const m = deleting; if (m) void run(() => deleteMessage(m.id, m.sender_id === meId ? 'Removed by sender' : 'Removed by staff'), 'Message removed').then(() => setDeleting(null)); }} onCancel={() => setDeleting(null)} />
    </Card>
  );
}
