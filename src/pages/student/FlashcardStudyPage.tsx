import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, Layers, RotateCcw, Shuffle } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { Spinner } from '@/components/common/Spinner';
import { useAsyncData } from '@/hooks/useAsyncData';
import { useAuth } from '@/features/auth/AuthContext';
import { getDeckWithCards, listMyCardProgress, recordReview, type Card as DeckCard } from '@/services/flashcardService';
import { cn } from '@/lib/utils';

function buildQueue(cards: DeckCard[], known: Map<string, boolean>, onlyLearning: boolean, shuffle: boolean): DeckCard[] {
  const list = onlyLearning ? cards.filter((c) => known.get(c.id) !== true) : [...cards];
  if (shuffle) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

function Study({ title, cards, initialKnown }: { title: string; cards: DeckCard[]; initialKnown: Map<string, boolean> }) {
  const { profile } = useAuth();
  const [known, setKnown] = useState(initialKnown);
  const [queue, setQueue] = useState(() => buildQueue(cards, initialKnown, false, false));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [round, setRound] = useState({ got: 0, again: 0 });
  const warned = useRef(false);
  const done = index >= queue.length;
  const card = queue[index];

  const answer = useCallback((isKnown: boolean) => {
    if (!card || !profile) return;
    setKnown((m) => new Map(m).set(card.id, isKnown));
    setRound((r) => ({ got: r.got + (isKnown ? 1 : 0), again: r.again + (isKnown ? 0 : 1) }));
    recordReview(profile.school_id, profile.id, card.id, isKnown).catch(() => { if (!warned.current) { warned.current = true; toast.error('Your progress could not be saved. Check your connection.'); } });
    setFlipped(false);
    setIndex((i) => i + 1);
  }, [card, profile]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (done) return;
      if (e.key === ' ' || e.key === 'Enter') { if (t?.tagName === 'BUTTON') return; e.preventDefault(); setFlipped((f) => !f); }
      else if (flipped && e.key === 'ArrowRight') answer(true);
      else if (flipped && e.key === 'ArrowLeft') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, done, flipped]);

  const restart = (onlyLearning: boolean, shuffle: boolean) => {
    setQueue(buildQueue(cards, known, onlyLearning, shuffle)); setIndex(0); setFlipped(false); setRound({ got: 0, again: 0 });
  };
  const knownCount = cards.filter((c) => known.get(c.id)).length;
  const learning = cards.length - knownCount;

  if (done) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        {queue.length === 0 ? <><Check className="mx-auto h-10 w-10 text-emerald-600" aria-hidden /><h2 className="mt-3 text-xl font-bold text-slate-900">You know every card!</h2><p className="mt-1 text-slate-500">Brilliant. You can start again any time to keep it fresh.</p></>
          : <><h2 className="text-xl font-bold text-slate-900">Round complete</h2><p className="mt-2 text-slate-600">{round.got} got it · {round.again} still learning</p></>}
        <p className="mt-3 text-sm text-slate-500">Overall: {knownCount} of {cards.length} cards known.</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Button disabled={learning === 0} onClick={() => restart(true, true)}><RotateCcw className="h-4 w-4" aria-hidden /> Practise the {learning} I am still learning</Button>
          <Button variant="secondary" onClick={() => restart(false, true)}><Shuffle className="h-4 w-4" aria-hidden /> Start again (shuffled)</Button>
        </div>
        <Link to="/student/flashcards" className="mt-5 inline-block text-sm font-semibold text-brand-700 hover:underline">Back to all decks</Link>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between text-sm text-slate-600"><span>{title}</span><span aria-live="polite">Card {index + 1} of {queue.length}</span></div>
      <div className="h-1.5 rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={index} aria-label="Round progress"><div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${(index / queue.length) * 100}%` }} /></div>
      <button onClick={() => setFlipped((f) => !f)} aria-label={flipped ? 'Showing the answer. Press to see the question' : 'Showing the question. Press to see the answer'}
        className={cn('flex min-h-[280px] w-full flex-col items-center justify-center rounded-2xl border-2 p-8 text-center shadow-card transition-colors', flipped ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-300')}>
        <span className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{flipped ? 'Answer' : 'Question'}</span>
        <span key={`${card.id}-${flipped}`} className="slide-fade whitespace-pre-wrap break-words text-2xl font-semibold text-slate-900 md:text-3xl" aria-live="polite">{flipped ? card.back : card.front}</span>
        {!flipped && <span className="mt-6 text-sm text-slate-400">Tap the card, or press Space, to flip</span>}
      </button>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" size="lg" disabled={!flipped} onClick={() => answer(false)}><RotateCcw className="h-4 w-4" aria-hidden /> Still learning</Button>
        <Button size="lg" disabled={!flipped} onClick={() => answer(true)}><Check className="h-4 w-4" aria-hidden /> Got it</Button>
      </div>
      <p className="text-center text-xs text-slate-400">Keyboard: Space flips the card, ← still learning, → got it</p>
    </div>
  );
}

export default function FlashcardStudyPage() {
  const { id } = useParams();
  const load = useCallback(async () => {
    if (!id) return null;
    const found = await getDeckWithCards(id);
    return found ? { ...found, progress: await listMyCardProgress() } : null;
  }, [id]);
  const { data, loading, error, reload } = useAsyncData(load);
  if (loading && !data) return <div className="flex justify-center py-16"><Spinner /></div>;
  if (error) return <ErrorState message={error} onRetry={() => void reload()} />;
  if (!data || data.cards.length === 0) return <EmptyState icon={Layers} title="This deck is not available" description="It may not be published yet, or it has no cards." action={<Link to="/student/flashcards"><Button>Back to decks</Button></Link>} />;
  return (
    <>
      <Link to="/student/flashcards" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> All decks</Link>
      <Study key={data.deck.id} title={data.deck.title} cards={data.cards} initialKnown={data.progress} />
    </>
  );
}
