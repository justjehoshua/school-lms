import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { TextField } from '@/components/forms/TextField';
import { TextAreaField } from '@/components/forms/TextAreaField';
import { SelectField } from '@/components/forms/SelectField';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useAuth } from '@/features/auth/AuthContext';
import { deleteNotice, listNotices, saveNotice, type Notice } from '@/services/noticeService';
import { friendlyError } from '@/lib/errors';
import { toLocalInput } from '@/utils/format';
import { NoticeCard } from './NoticeCard';

const schema = z.object({
  audience: z.string().optional(),
  title: z.string().trim().min(2, 'Enter a title').max(120, 'Keep the title under 120 characters'),
  body: z.string().trim().min(1, 'Write your notice').max(2000, 'Keep it under 2000 characters'),
  pinned: z.boolean(),
  expires: z.string(),
});
type Values = z.infer<typeof schema>;

function NoticeForm({ initial, classes, allowSchoolWide, onSaved, onCancel }: {
  initial: Notice | null; classes: { value: string; label: string }[]; allowSchoolWide: boolean; onSaved: () => void; onCancel: () => void;
}) {
  const { profile } = useAuth();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { audience: initial?.class_id ?? (allowSchoolWide ? '' : classes[0]?.value ?? ''), title: initial?.title ?? '', body: initial?.body ?? '', pinned: initial?.pinned ?? false, expires: initial?.expires_at ? toLocalInput(initial.expires_at).slice(0, 10) : '' },
  });
  const onSubmit = async (v: Values) => {
    const audience = v.audience ?? initial?.class_id ?? '';
    if (!allowSchoolWide && !audience) return setError('audience', { message: 'Choose a class' });
    try {
      await saveNotice(profile!.school_id, initial?.id ?? null, { class_id: audience || null, title: v.title, body: v.body, pinned: v.pinned, expires_at: v.expires ? new Date(`${v.expires}T23:59:59`).toISOString() : null });
      toast.success(initial ? 'Notice updated' : 'Notice posted');
      onSaved();
    } catch (e) { toast.error(friendlyError(e)); }
  };
  const options = allowSchoolWide ? [{ value: '', label: 'Whole school' }, ...classes] : classes;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <SelectField label="Who is it for?" disabled={!!initial} options={classes} placeholder={allowSchoolWide ? 'Whole school' : 'Choose a class'} error={errors.audience?.message} {...register('audience')} />
      <TextField label="Title" error={errors.title?.message} {...register('title')} />
      <TextAreaField label="Message" rows={5} error={errors.body?.message} {...register('body')} />
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <TextField label="Hide after (optional)" type="date" {...register('expires')} />
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" {...register('pinned')} /> Pin to the top</label>
      </div>
      {options.length === 0 && <p className="text-sm text-amber-700">You are not assigned to any class yet.</p>}
      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>{initial ? 'Save changes' : 'Post notice'}</Button>
      </div>
    </form>
  );
}

export function NoticeManager({ classes, allowSchoolWide, meId, isAdmin }: { classes: { value: string; label: string }[]; allowSchoolWide: boolean; meId: string; isAdmin: boolean }) {
  const { data, loading, error, reload } = useAsyncData(listNotices);
  const [editing, setEditing] = useState<Notice | null | 'new'>(null);
  const [deleting, setDeleting] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const label = (n: Notice) => (n.class_id ? classes.find((c) => c.value === n.class_id)?.label ?? 'Class' : 'Whole school');

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try { await deleteNotice(deleting.id); toast.success('Notice deleted'); setDeleting(null); await reload(); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setBusy(false); }
  };

  return (
    <>
      <div className="mb-5 flex justify-end"><Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> New notice</Button></div>
      {loading && !data ? <div className="flex justify-center py-16"><Spinner /></div>
        : error ? <ErrorState message={error} onRetry={() => void reload()} />
        : data && data.length === 0 ? <EmptyState icon={Megaphone} title="No notices yet" description="Post a notice and the students in that class will see it on their dashboard and notice board." action={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> New notice</Button>} />
        : <div className="space-y-4">{data?.map((n) => (
          <NoticeCard key={n.id} notice={n} audience={label(n)} actions={(n.author_id === meId || isAdmin) && (
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" aria-label={`Edit ${n.title}`} onClick={() => setEditing(n)}><Pencil className="h-4 w-4" /></Button>
              <Button variant="ghost" size="sm" aria-label={`Delete ${n.title}`} onClick={() => setDeleting(n)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
            </div>)} />))}</div>}

      <Modal open={editing !== null} title={editing === 'new' ? 'New notice' : 'Edit notice'} onClose={() => setEditing(null)}>
        {editing !== null && <NoticeForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} classes={classes} allowSchoolWide={allowSchoolWide} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
      </Modal>
      <ConfirmDialog open={!!deleting} title="Delete this notice?" loading={busy} message={`"${deleting?.title}" will disappear from every student's notice board.`} onConfirm={() => void confirmDelete()} onCancel={() => setDeleting(null)} />
    </>
  );
}
