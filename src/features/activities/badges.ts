import { BookOpen, Flame, Footprints, GraduationCap, Layers, Medal, Rocket, Star, Trophy, Zap, type LucideIcon } from 'lucide-react';
import type { LearningStats } from '@/services/activityService';

export interface BadgeDef { id: string; name: string; description: string; icon: LucideIcon; metric: keyof LearningStats; target: number }

// Badges are worked out from the student's own numbers, so they can never be handed out by mistake or faked.
export const BADGES: BadgeDef[] = [
  { id: 'first-step', name: 'First Step', description: 'Finish your first lesson', icon: Footprints, metric: 'lessons_completed', target: 1 },
  { id: 'bookworm', name: 'Bookworm', description: 'Finish 5 lessons', icon: BookOpen, metric: 'lessons_completed', target: 5 },
  { id: 'scholar', name: 'Scholar', description: 'Finish 20 lessons', icon: GraduationCap, metric: 'lessons_completed', target: 20 },
  { id: 'on-a-roll', name: 'On a Roll', description: 'Learn 3 days in a row', icon: Flame, metric: 'longest_streak', target: 3 },
  { id: 'week-warrior', name: 'Week Warrior', description: 'Learn 7 days in a row', icon: Zap, metric: 'longest_streak', target: 7 },
  { id: 'unstoppable', name: 'Unstoppable', description: 'Learn 14 days in a row', icon: Rocket, metric: 'longest_streak', target: 14 },
  { id: 'regular', name: 'Regular', description: 'Be active on 10 different days', icon: Medal, metric: 'active_days', target: 10 },
  { id: 'quiz-starter', name: 'Quiz Starter', description: 'Submit your first exercise', icon: Star, metric: 'exercises_submitted', target: 1 },
  { id: 'card-shark', name: 'Card Shark', description: 'Know 25 flashcards', icon: Layers, metric: 'cards_known', target: 25 },
  { id: 'sharp-mind', name: 'Sharp Mind', description: 'Get full marks on 3 exercises', icon: Trophy, metric: 'perfect_scores', target: 3 },
];

export const isEarned = (b: BadgeDef, s: LearningStats) => s[b.metric] >= b.target;
export const progressTo = (b: BadgeDef, s: LearningStats) => Math.min(100, Math.round((s[b.metric] / b.target) * 100));
export const nextBadge = (s: LearningStats): BadgeDef | undefined =>
  BADGES.filter((b) => !isEarned(b, s)).sort((a, b) => progressTo(b, s) - progressTo(a, s))[0];
