import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Spinner } from '@/components/common/Spinner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { deleteMessage, listActiveMutes, listOpenReports, resolveReport, saveChatSettings, unmuteStudent, type ChatSettings } from '@/services/chatService';
import { friendlyError } from '@/lib/errors';
import { formatDateTime } from '@/utils/format';

export function ModerationPanel({ settings, onSettingsChanged }: { settings: ChatSettings; onSettingsChanged: () => void }) {
  const classId = settings.class_id;
  const load = useCallback(async () => {
    const [reports, mutes] = await Promise.all([listOpenReports(classId), listActiveMutes(classId)]);
    return { reports, mutes };
  }, [classId]);
  const { data, loading, reload } = useAsyncData(load);
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<unknown>, ok: string, after: () => void | Promise<void>) => {
    setBusy(true);
    try { await fn(); toast.success(ok); await after(); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setBusy(false); }
  };
  const change = (patch: Partial<ChatSettings>) => act(() => saveChatSettings({ ...settings, ...patch }), 'Chat settings saved', onSettingsChanged);

  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-4">
        <h2 className="font-semibold text-slate-900">Chat settings</h2>
        <label className="flex items-center justify-between gap-3 text-sm text-slate-700"><span>Chat is open for this class</span>
          <input type="checkbox" role="switch" checked={settings.enabled} disabled={busy} onChange={(e) => void change({ enabled: e.target.checked })} className="h-5 w-5 rounded border-slate-300" /></label>
        <label className="flex items-center justify-between gap-3 text-sm text-slate-700"><span>Pause chat (students cannot post)</span>
          <input type="checkbox" role="switch" checked={settings.locked} disabled={busy || !settings.enabled} onChange={(e) => void change({ locked: e.target.checked })} className="h-5 w-5 rounded border-slate-300" /></label>
        <div className="flex items-center justify-between gap-3 text-sm text-slate-700"><label htmlFor="slow">Slow mode</label>
          <select id="slow" value={settings.slow_mode_seconds} disabled={busy} onChange={(e) => void change({ slow_mode_seconds: Number(e.target.value) })} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm">
            {[0, 5, 10, 30, 60].map((s) => <option key={s} value={s}>{s === 0 ? 'Off' : `${s} seconds between messages`}</option>)}</select></div>
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold text-slate-900">Reports {data && data.reports.length > 0 && <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">{data.reports.length}</span>}</h2>
        {loading && !data ? <div className="py-4"><Spinner /></div> : !data || data.reports.length === 0 ? <p className="mt-2 text-sm text-slate-500">No open reports.</p> : (
          <ul className="mt-3 space-y-3">{data.reports.map((r) => (
            <li key={r.id} className="rounded-lg border border-slate-200 p-3 text-sm">
              <p className="font-medium text-slate-900">{r.sender_name}</p>
              <p className="mt-0.5 break-words text-slate-700">{r.message_body}</p>
              {r.reason && <p className="mt-1 text-slate-500">Reason: {r.reason}</p>}
              <p className="mt-1 text-xs text-slate-400">{formatDateTime(r.created_at)}</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant="danger" disabled={busy} onClick={() => void act(() => deleteMessage(r.message_id, 'Removed after a report'), 'Message removed', reload)}>Remove message</Button>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(() => resolveReport(r.id), 'Report dismissed', reload)}>Dismiss</Button>
              </div></li>))}</ul>)}
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold text-slate-900">Muted students</h2>
        {!data || data.mutes.length === 0 ? <p className="mt-2 text-sm text-slate-500">Nobody is muted. Mute someone from the options menu on their message.</p> : (
          <ul className="mt-3 divide-y divide-slate-100">{data.mutes.map((m) => (
            <li key={m.student_id} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{m.student_name}<br /><span className="text-xs text-slate-500">until {formatDateTime(m.muted_until)}</span></span>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(() => unmuteStudent(classId, m.student_id), 'Unmuted', reload)}>Unmute</Button></li>))}</ul>)}
      </Card>
    </div>
  );
}
