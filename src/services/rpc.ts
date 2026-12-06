import { supabase } from '@/lib/supabase';
import { UserFacingError } from '@/lib/errors';

/** Calls a database function. Messages the database raises on purpose are written for people, so they are shown as-is. */
export async function rpc<T = void>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    if (error.code === 'P0001' || error.code === '42501') throw new UserFacingError(error.message);
    throw error;
  }
  return data as T;
}
