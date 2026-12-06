import { supabase } from '@/lib/supabase';
import { UserFacingError } from '@/lib/errors';
import { rpc } from '@/services/rpc';

export interface AiResult { text: string; usage: { input: number; output: number }; remaining: number }
export interface AiStatus { enabled: boolean; remaining: number; daily_limit: number }
export interface AiSettings {
  enabled: boolean; teacher_features: boolean; student_features: boolean;
  daily_limit_teacher: number; daily_limit_student: number; monthly_token_budget: number; model: 'claude-sonnet-5-5' | 'claude-haiku-5-5';
}
export const DEFAULT_AI_SETTINGS: AiSettings = { enabled: false, teacher_features: true, student_features: false, daily_limit_teacher: 30, daily_limit_student: 20, monthly_token_budget: 2000000, model: 'claude-sonnet-5-5' };

const check = (res: { error: unknown }) => { if (res.error) throw res.error; };

/** Every AI request goes through the secure server function. The browser never sees the AI key. */
export async function callAi(feature: string, params: Record<string, unknown> = {}): Promise<AiResult> {
  const { data, error } = await supabase.functions.invoke('ai-assist', { body: { feature, params } });
  if (error) {
    let message = 'Could not reach the AI helper. Check that the "ai-assist" function is deployed.';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) message = ((await ctx.json()) as { error?: string }).error ?? message;
    } catch { /* keep the default message */ }
    throw new UserFacingError(message);
  }
  if (data && typeof data === 'object' && 'error' in data) throw new UserFacingError(String((data as { error: unknown }).error));
  return data as AiResult;
}

export async function getAiStatus(): Promise<AiStatus> {
  const rows = await rpc<AiStatus[] | AiStatus | null>('ai_my_status', {});
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row ?? { enabled: false, remaining: 0, daily_limit: 0 };
}

// ---- administrator ----
export async function getAiSettings(): Promise<AiSettings> {
  const res = await supabase.from('ai_settings').select('enabled, teacher_features, student_features, daily_limit_teacher, daily_limit_student, monthly_token_budget, model').maybeSingle();
  check(res);
  return (res.data as AiSettings | null) ?? DEFAULT_AI_SETTINGS;
}
export async function saveAiSettings(schoolId: string, s: AiSettings) {
  check(await supabase.from('ai_settings').upsert({ school_id: schoolId, ...s }, { onConflict: 'school_id' }));
}

export interface UsageSummary { calls: number; errors: number; inputTokens: number; outputTokens: number; today: number; byFeature: { feature: string; calls: number; tokens: number }[]; byRole: { role: string; calls: number }[] }
export async function getMonthUsage(): Promise<UsageSummary> {
  const start = new Date(); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  const res = await supabase.from('ai_usage').select('feature, role, status, input_tokens, output_tokens, created_at').gte('created_at', start.toISOString()).order('created_at', { ascending: false }).limit(5000);
  check(res);
  type Row = { feature: string; role: string; status: string; input_tokens: number; output_tokens: number; created_at: string };
  const rows = (res.data ?? []) as Row[];
  const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
  const feat = new Map<string, { calls: number; tokens: number }>(); const role = new Map<string, number>();
  let inputTokens = 0; let outputTokens = 0; let errors = 0; let today = 0; let calls = 0;
  rows.forEach((r) => {
    inputTokens += r.input_tokens; outputTokens += r.output_tokens;
    if (r.status === 'error') errors++; else calls++;
    if (new Date(r.created_at) >= dayStart) today++;
    const f = feat.get(r.feature) ?? { calls: 0, tokens: 0 }; feat.set(r.feature, { calls: f.calls + 1, tokens: f.tokens + r.input_tokens + r.output_tokens });
    role.set(r.role, (role.get(r.role) ?? 0) + 1);
  });
  return { calls, errors, inputTokens, outputTokens, today, byFeature: [...feat].map(([feature, v]) => ({ feature, ...v })).sort((a, b) => b.calls - a.calls), byRole: [...role].map(([role, calls]) => ({ role, calls })) };
}
