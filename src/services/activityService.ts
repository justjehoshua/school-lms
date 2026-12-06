import { rpc } from '@/services/rpc';

export interface LearningStats {
  current_streak: number; longest_streak: number; active_days: number;
  lessons_completed: number; exercises_submitted: number; perfect_scores: number; cards_known: number;
}
const EMPTY: LearningStats = { current_streak: 0, longest_streak: 0, active_days: 0, lessons_completed: 0, exercises_submitted: 0, perfect_scores: 0, cards_known: 0 };

export async function getMyStats(): Promise<LearningStats> {
  const rows = await rpc<LearningStats[] | LearningStats | null>('my_learning_stats', {});
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row ? { ...EMPTY, ...row } : EMPTY;
}
