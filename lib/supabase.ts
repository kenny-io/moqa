import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';

/**
 * Supabase is the production data path. It is created lazily: the previous
 * module-scope `createClientComponentClient()` threw during import whenever
 * env vars were absent, which took down every page that touched this module.
 *
 * Only `lib/supabase/store.tsx` calls `getSupabase()`. `StoreProvider` mounts
 * that store when `isSupabaseConfigured` is true and the in-memory demo store
 * (`lib/demo/store.tsx`) otherwise, so nothing here runs without credentials.
 */

export const isSupabaseConfigured =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

type SupabaseClient = ReturnType<typeof createClientComponentClient>;

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to use the live backend.'
    );
  }
  client ??= createClientComponentClient();
  return client;
}
