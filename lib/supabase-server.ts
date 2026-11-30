import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Server-side Supabase client for the inbound webhook route, created lazily.
 *
 * The route has no user session, so it must be able to read an endpoint's
 * config and insert a request on its own. It prefers
 * `SUPABASE_SERVICE_ROLE_KEY` (server-only, never sent to the browser) and
 * falls back to the anon key for deployments whose policies allow that.
 */

export const isSupabaseConfigured =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

let client: SupabaseClient | null = null;

export function getSupabaseServer(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    (process.env.SUPABASE_SERVICE_ROLE_KEY as string) ??
      (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string)
  );
  return client;
}
