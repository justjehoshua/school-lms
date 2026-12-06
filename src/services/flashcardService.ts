import { supabase } from '@/lib/supabase';
import { rpc } from '@/services/rpc';

export interface Deck { id: string; class_id: string; subject_id: string; title: string; description: string | null; is_published: boolean; card_ids: string[] }
export interface Card { id: string; front: string; back: string }
export interface CardDraft { key: string; id: string | null; front: string; back: string }

const check = (res: { error: unknown }) => { if (res.error) throw res.error; };
const DECK_COLS = 'id, class_id, subject_id, title, description, is_published';

export async function listDecks(): Promise<Deck[]> {
  const res = await supabase.from('flashcard_decks').select(`${DECK_COLS}, flashcards(id)`).order('created_at', { ascending: false });
  check(res);
  type Row = Omit<Deck, 'card_ids'> & { flashcards: { id: string }[] | null };
  return ((res.data ?? []) as Row[]).map(({ flashcards, ...d }) => ({ ...d, card_ids: (flashcards ?? []).map((c) => c.id) }));
}

export async function getDeckWithCards(id: string): Promise<{ deck: Omit<Deck, 'card_ids'>; cards: Card[] } | null> {
  const [d, c] = await Promise.all([
    supabase.from('flashcard_decks').select(DECK_COLS).eq('id', id).maybeSingle(),
    supabase.from('flashcards').select('id, front, back').eq('deck_id', id).order('position'),
  ]);
  check(d); check(c);
  if (!d.data) return null;
  return { deck: d.data as Omit<Deck, 'card_ids'>, cards: (c.data ?? []) as Card[] };
}

export function saveDeck(a: { id: string | null; class_id: string; subject_id: string; title: string; description: string; is_published: boolean; cards: CardDraft[] }) {
  return rpc<string>('save_flashcard_deck', {
    p_deck: a.id, p_class: a.class_id, p_subject: a.subject_id, p_title: a.title, p_description: a.description, p_published: a.is_published,
    p_cards: a.cards.map((c) => ({ id: c.id, front: c.front, back: c.back })),
  });
}
export async function deleteDeck(id: string) { check(await supabase.from('flashcard_decks').delete().eq('id', id)); }

// ---- student progress ----
export async function listMyCardProgress(): Promise<Map<string, boolean>> {
  const res = await supabase.from('flashcard_progress').select('card_id, known');
  check(res);
  return new Map(((res.data ?? []) as { card_id: string; known: boolean }[]).map((r) => [r.card_id, r.known]));
}
export async function recordReview(schoolId: string, studentId: string, cardId: string, known: boolean) {
  check(await supabase.from('flashcard_progress').upsert({ school_id: schoolId, student_id: studentId, card_id: cardId, known, last_reviewed_at: new Date().toISOString() }, { onConflict: 'student_id,card_id' }));
}

/** "front | back" per line, or tab separated (pasted from a spreadsheet). */
export function parseBulk(text: string): { front: string; back: string }[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const i = line.includes('\t') ? line.indexOf('\t') : line.indexOf('|');
    if (i < 0) return [];
    const front = line.slice(0, i).trim(); const back = line.slice(i + 1).trim();
    return front && back ? [{ front, back }] : [];
  });
}
