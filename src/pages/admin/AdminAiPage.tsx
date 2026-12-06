import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning';
import { useAuth } from '@/features/auth/AuthContext';
import { callAi, getAiSettings, getMonthUsage, saveAiSettings, type AiSettings } from '@/services/aiService';
import { friendlyError } from '@/lib/errors';

const FEATURE_NAMES: Record<string, string> = { ping: 'Connection test' };

function Switch({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4 py-2 text-sm">
      <span><span className="font-medium text-slate-900">{label}</span>{hint && <span className="block text-slate-500">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300" />
    </label>
  );
}

function Panel({ initial, onSaved }: { initial: AiSettings; onSaved: () => void }) {
  const { profile } = useAuth();
  const [s, setS] = useState<AiSettings>(initial);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const dirty = JSON.stringify(s) !== JSON.stringify(initial);
  useUnsavedWarning(dirty);
  const usage = useAsyncData(getMonthUsage);
  const set = <K extends keyof AiSettings>(k: K, v: AiSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || min)));

  const save = async () => {
    setSaving(true);
    try { await saveAiSettings(profile!.school_id, s); toast.success('AI settings saved'); onSaved(); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setSaving(false); }
  };
  const runTest = async () => {
    setTesting(true); setTest(null);
    try { const r = await callAi('ping'); setTest({ ok: true, message: `The AI helper answered: "${r.text}" (${r.usage.input + r.usage.output} tokens).` }); void usage.reload(); }
    catch (e) { setTest({ ok: false, message: friendlyError(e) }); }
    finally { setTesting(false); }
  };

  const u = usage.data;
  const used = u ? u.inputTokens + u.outputTokens : 0;
  const pct = Math.min(100, Math.round((used / s.monthly_token_budget) * 100));
  const input = 'h-10 w-28 rounded-lg border border-slate-300 bg-white px-3 text-sm';

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card className="p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">Switches</h2>
            <Button loading={saving} disabled={!dirty} onClick={() => void save()}>Save settings</Button></div>
          <div className="mt-2 divide-y divide-slate-100">
            <Switch label="Turn AI tools on for this school" hint="Everything below does nothing while this is off." checked={s.enabled} onChange={(v) => set('enabled', v)} />
            <Switch label="Teacher tools" hint="Drafting lessons, exercises and flashcards. Teachers always review the result before saving." checked={s.teacher_features} disabled={!s.enabled} onChange={(v) => set('teacher_features', v)} />
            <Switch label="Student tools" hint="Not available yet. It will arrive in a later update, and stays off until you choose otherwise." checked={false} disabled onChange={() => undefined} />
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="font-semibold text-slate-900">Limits and model</h2>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><label htmlFor="lt" className="text-slate-700">Requests per teacher per day</label>
            <input id="lt" type="number" min={1} max={500} value={s.daily_limit_teacher} onChange={(e) => set('daily_limit_teacher', num(e.target.value, 1, 500))} className={input} /></div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><label htmlFor="ls" className="text-slate-700">Requests per student per day (later update)</label>
            <input id="ls" type="number" min={1} max={200} value={s.daily_limit_student} onChange={(e) => set('daily_limit_student', num(e.target.value, 1, 200))} className={input} /></div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><label htmlFor="mb" className="text-slate-700">Monthly budget for the whole school (tokens)</label>
            <input id="mb" type="number" min={10000} step={100000} value={s.monthly_token_budget} onChange={(e) => set('monthly_token_budget', num(e.target.value, 10000, 1000000000))} className={`${input} w-36`} /></div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><label htmlFor="md" className="text-slate-700">Model</label>
            <select id="md" value={s.model} onChange={(e) => set('model', e.target.value as AiSettings['model'])} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="claude-sonnet-5-5">Sonnet (best quality)</option><option value="claude-haiku-5-5">Haiku (fastest, lowest cost)</option></select></div>
          <p className="text-xs text-slate-500">A token is roughly three quarters of a word. One drafted lesson typically uses a few thousand tokens. When the monthly budget is reached, AI pauses for everyone until next month.</p>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold text-slate-900">Test the connection</h2>
          <p className="mt-1 text-sm text-slate-500">Sends one tiny request to check that the AI key is set up correctly. It works even while the switch above is off.</p>
          <Button className="mt-3" variant="secondary" loading={testing} onClick={() => void runTest()}><Sparkles className="h-4 w-4" aria-hidden /> Test AI connection</Button>
          {test && <p role="status" className={`mt-3 flex items-start gap-2 rounded-lg p-3 text-sm ${test.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-800'}`}>
            {test.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}{test.message}</p>}
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="font-semibold text-slate-900">This month</h2>
          {usage.loading && !u ? <div className="py-4"><Spinner /></div> : !u ? <p className="mt-2 text-sm text-slate-500">Usage could not be loaded.</p> : (
            <>
              <p className="mt-2 text-3xl font-bold text-slate-900">{u.calls}<span className="ml-1 text-sm font-medium text-slate-500">requests</span></p>
              <p className="text-sm text-slate-500">{u.today} today · {u.errors} failed</p>
              <div className="mt-3 h-1.5 rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Monthly budget used"><div className={`h-full rounded-full ${pct > 85 ? 'bg-red-500' : 'bg-brand-600'}`} style={{ width: `${pct}%` }} /></div>
              <p className="mt-1 text-xs text-slate-500">{used.toLocaleString()} of {s.monthly_token_budget.toLocaleString()} tokens ({pct}%)</p>
              {u.byFeature.length > 0 && <ul className="mt-4 divide-y divide-slate-100 text-sm">{u.byFeature.map((f) => <li key={f.feature} className="flex justify-between py-1.5"><span className="text-slate-700">{FEATURE_NAMES[f.feature] ?? f.feature}</span><span className="text-slate-500">{f.calls} · {f.tokens.toLocaleString()} tokens</span></li>)}</ul>}
            </>)}
        </Card>
        <Card className="p-5 text-sm text-slate-600">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900"><ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden /> How your data is handled</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>The AI key is kept on the server. Nobody in the app can see it.</li>
            <li>Only the text a teacher is working on is sent. Student names are never sent.</li>
            <li>The system records who used which tool and how many tokens, never what was asked or answered.</li>
            <li>AI output is always a draft. Nothing is published, graded or shown to students until a teacher confirms it.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

export default function AdminAiPage() {
  const load = useCallback(() => getAiSettings(), []);
  const { data, loading, error, reload } = useAsyncData(load);
  return (
    <>
      <PageHeader title="AI Assistant" description="Control whether AI tools are available, who can use them, and how much they can be used." />
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error || !data ? <ErrorState message={error ?? 'Could not load the AI settings.'} onRetry={() => void reload()} />
        : <Panel key={JSON.stringify(data)} initial={data} onSaved={() => void reload()} />}
    </>
  );
}
