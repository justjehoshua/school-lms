import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowLeft, ArrowUp, ClipboardPaste, Layers, Plus, Save, Trash2 } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { TextField } from '@/components/forms/TextField';
import { SelectField } from '@/components/forms/SelectField';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning';
import { loadTeacherContext, type TeacherContext } from '@/features/schemes/useTeacherContext';
import { deleteDeck, getDeckWithCards, parseBulk, saveDeck, type Card as DeckCard, type CardDraft } from '@/services/flashcardService';
import { friendlyError } from '@/lib/errors';

interface Loaded { ctx: TeacherContext; deck: { id: string; class_id: string; subject_id: string; title: string; description: string | null; is_published: boolean } | null; cards: DeckCard[] }
const blank = (): CardDraft => ({ key: crypto.randomUUID(), id: null, front: '', back: '' });

function Editor({ data, onSaved }: { data: Loaded; onSaved: () => void }) {
  const { ctx, deck } = data;
  const navigate = useNavigate();
  const [title, setTitle] = useState(deck?.title ?? '');
  const [description, setDescription] = useState(deck?.description ?? '');
  const [classId, setClassId] = useState(deck?.class_id ?? '');
  const [subjectId, setSubjectId] = useState(deck?.subject_id ?? '');
  const [published, setPublished] = useState(deck?.is_published ?? false);
  const [cards, setCards] = useState<CardDraft[]>(data.cards.length ? data.cards.map((c) => ({ key: c.id, id: c.id, front: c.front, back: c.back })) : [blank(), blank(), blank()]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [deleting, setDeleting] = useState(false);
  useUnsavedWarning(dirty);
  const touch = () => setDirty(true);

  const classOptions = [...new Set(ctx.assignments.map((a) => a.class_id))].map((id) => ({ value: id, label: ctx.className.get(id) ?? 'Class' }));
  const subjectOptions = ctx.assignments.filter((a) => a.class_id === classId).map((a) => ({ value: a.subject_id, label: ctx.subjectName.get(a.subject_id) ?? 'Subject' }));
  const patch = (key: string, p: Partial<CardDraft>) => { setCards((cs) => cs.map((c) => (c.key === key ? { ...c, ...p } : c))); touch(); };
  const move = (i: number, dir: -1 | 1) => { setCards((cs) => { const a = [...cs]; [a[i], a[i + dir]] = [a[i + dir], a[i]]; return a; }); touch(); };

  const save = async () => {
    const filled = cards.filter((c) => c.front.trim() || c.back.trim());
    if (title.trim().length < 2) return void toast.error('Give the deck a title.');
    if (!classId || !subjectId) return void toast.error('Choose a class and subject.');
    const incomplete = filled.findIndex((c) => !c.front.trim() || !c.back.trim());
    if (incomplete >= 0) return void toast.error(`Card ${incomplete + 1} needs both a front and a back.`);
    if (published && filled.length === 0) return void toast.error('Add at least one card before publishing.');
    setSaving(true);
    try {
      const id = await saveDeck({ id: deck?.id ?? null, class_id: classId, subject_id: subjectId, title, description, is_published: published, cards: filled });
      toast.success('Deck saved');
      setDirty(false);
      if (!deck) navigate(`/teacher/flashcards/${id}`, { replace: true }); else onSaved();
    } catch (e) { toast.error(friendlyError(e)); }
    finally { setSaving(false); }
  };

  const importBulk = () => {
    const parsed = parseBulk(bulkText);
    if (parsed.length === 0) return void toast.error('No cards found. Use one card per line: front | back');
    setCards((cs) => [...cs.filter((c) => c.front.trim() || c.back.trim()), ...parsed.map((p) => ({ ...blank(), ...p }))]);
    touch(); setBulkOpen(false); setBulkText('');
    toast.success(`${parsed.length} card${parsed.length === 1 ? '' : 's'} added`);
  };

  const remove = async () => {
    if (!deck) return;
    try { await deleteDeck(deck.id); toast.success('Deck deleted'); setDirty(false); navigate('/teacher/flashcards', { replace: true }); }
    catch (e) { toast.error(friendlyError(e)); setDeleting(false); }
  };

  return (
    <>
      <Link to="/teacher/flashcards" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> Flashcards</Link>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">{deck ? 'Edit deck' : 'New deck'}</h1>
        <div className="flex gap-2">
          {deck && <Button variant="secondary" onClick={() => setDeleting(true)}><Trash2 className="h-4 w-4 text-red-600" aria-hidden /> Delete</Button>}
          <Button loading={saving} onClick={() => void save()}><Save className="h-4 w-4" aria-hidden /> Save deck</Button>
        </div>
      </div>

      <div className="space-y-5">
        <Card className="space-y-4 p-5">
          <TextField label="Deck title" placeholder="e.g. Fractions vocabulary" value={title} maxLength={120} onChange={(e) => { setTitle(e.target.value); touch(); }} />
          <TextField label="Description (optional)" value={description} maxLength={300} onChange={(e) => { setDescription(e.target.value); touch(); }} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Class" placeholder="Choose class" disabled={!!deck} value={classId} options={classOptions} onChange={(e) => { setClassId(e.target.value); setSubjectId(''); touch(); }} />
            <SelectField label="Subject" placeholder={classId ? 'Choose subject' : 'Pick a class first'} disabled={!!deck || !classId} value={subjectId} options={subjectOptions} onChange={(e) => { setSubjectId(e.target.value); touch(); }} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={published} onChange={(e) => { setPublished(e.target.checked); touch(); }} className="h-4 w-4 rounded border-slate-300" /> Published (visible to students in the class)</label>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Cards <span className="text-sm font-medium text-slate-500">{cards.filter((c) => c.front.trim() && c.back.trim()).length}</span></h2>
          <Button variant="secondary" onClick={() => setBulkOpen(true)}><ClipboardPaste className="h-4 w-4" aria-hidden /> Paste many cards</Button>
        </div>

        {cards.map((c, i) => (
          <Card key={c.key} className="p-4">
            <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold text-slate-500">Card {i + 1}</span>
              <div className="flex gap-0.5">
                <Button variant="ghost" size="sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button variant="ghost" size="sm" aria-label="Move down" disabled={i === cards.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                <Button variant="ghost" size="sm" aria-label={`Delete card ${i + 1}`} onClick={() => { setCards((cs) => cs.filter((x) => x.key !== c.key)); touch(); }}><Trash2 className="h-4 w-4 text-red-600" /></Button></div></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label htmlFor={`f-${c.key}`} className="mb-1 block text-sm font-medium text-slate-700">Front (question or term)</label>
                <textarea id={`f-${c.key}`} rows={2} maxLength={500} value={c.front} onChange={(e) => patch(c.key, { front: e.target.value })} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></div>
              <div><label htmlFor={`b-${c.key}`} className="mb-1 block text-sm font-medium text-slate-700">Back (answer or meaning)</label>
                <textarea id={`b-${c.key}`} rows={2} maxLength={1000} value={c.back} onChange={(e) => patch(c.key, { back: e.target.value })} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></div>
            </div>
          </Card>))}
        <Button variant="secondary" onClick={() => { setCards((cs) => [...cs, blank()]); touch(); }}><Plus className="h-4 w-4" aria-hidden /> Add card</Button>
      </div>

      <Modal open={bulkOpen} title="Paste many cards" onClose={() => setBulkOpen(false)}>
        <p className="mb-2 text-sm text-slate-600">One card per line, with the front and back separated by <code>|</code>. You can also paste two columns straight from a spreadsheet.</p>
        <textarea aria-label="Cards to add" rows={9} value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={'numerator | the top number of a fraction\ndenominator | the bottom number of a fraction'} className="w-full rounded-lg border border-slate-300 p-3 font-mono text-sm" />
        <p className="mt-1 text-sm text-slate-500">{parseBulk(bulkText).length} card{parseBulk(bulkText).length === 1 ? '' : 's'} found</p>
        <div className="mt-4 flex justify-end gap-3"><Button variant="secondary" onClick={() => setBulkOpen(false)}>Cancel</Button><Button disabled={parseBulk(bulkText).length === 0} onClick={importBulk}>Add cards</Button></div>
      </Modal>
      <ConfirmDialog open={deleting} title="Delete this deck?" message="The deck, its cards and every student's progress on it will be deleted." onConfirm={() => void remove()} onCancel={() => setDeleting(false)} />
    </>
  );
}

export default function FlashcardEditorPage() {
  const { id } = useParams();
  const load = useCallback(async (): Promise<Loaded | null> => {
    const ctx = await loadTeacherContext();
    if (!id) return { ctx, deck: null, cards: [] };
    const found = await getDeckWithCards(id);
    return found ? { ctx, deck: found.deck, cards: found.cards } : null;
  }, [id]);
  const { data, loading, error, reload } = useAsyncData(load);
  if (loading && !data) return <div className="flex justify-center py-16"><Spinner /></div>;
  if (error) return <ErrorState message={error} onRetry={() => void reload()} />;
  if (!data) return <EmptyState icon={Layers} title="Deck not found" description="It may have been deleted, or you may not have access to it." action={<Link to="/teacher/flashcards"><Button>Back to flashcards</Button></Link>} />;
  if (data.ctx.assignments.length === 0) return <EmptyState icon={Layers} title="No classes assigned yet" description="Ask your school administrator to assign you to a class and subject first." />;
  return <Editor key={data.deck?.id ?? 'new'} data={data} onSaved={() => void reload()} />;
}
