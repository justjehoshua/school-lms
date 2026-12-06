import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useAuth } from '@/features/auth/AuthContext';
import { addBlockedWord, listBlockedWords, removeBlockedWord } from '@/services/chatService';
import { friendlyError } from '@/lib/errors';

export function BlockedWords() {
  const { profile } = useAuth();
  const load = useCallback(() => listBlockedWords(), []);
  const { data, reload } = useAsyncData(load);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const w = word.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!/^[a-z0-9]+( [a-z0-9]+)*$/.test(w) || w.length < 2 || w.length > 40) return void toast.error('Use 2 to 40 letters or numbers. No symbols.');
    setBusy(true);
    try { await addBlockedWord(profile!.school_id, w); setWord(''); await reload(); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setBusy(false); }
  };
  const remove = async (w: string) => {
    setBusy(true);
    try { await removeBlockedWord(w); await reload(); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setBusy(false); }
  };

  return (
    <Card className="p-5">
      <h2 className="font-semibold text-slate-900">Blocked words (all class chats)</h2>
      <p className="mt-1 text-sm text-slate-500">Messages containing these words are not sent. Links, email addresses and phone numbers are always blocked. Add words that are not acceptable in your school.</p>
      <div className="mt-3 flex gap-2">
        <input aria-label="Word to block" value={word} maxLength={40} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void add(); }} placeholder="Add a word" className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm" />
        <Button onClick={() => void add()} loading={busy} disabled={!word.trim()}>Add</Button>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {(data ?? []).length === 0 && <li className="text-sm text-slate-500">No blocked words yet.</li>}
        {(data ?? []).map((w) => <li key={w} className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-sm text-slate-700">{w}<button aria-label={`Remove ${w}`} disabled={busy} onClick={() => void remove(w)} className="rounded-full p-1 hover:bg-slate-200"><X className="h-3.5 w-3.5" /></button></li>)}
      </ul>
    </Card>
  );
}
