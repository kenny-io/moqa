'use client';

import { isSupabaseConfigured } from '@/lib/supabase';
import { DemoStoreProvider } from '@/lib/demo/store';
import { SupabaseStoreProvider } from '@/lib/supabase/store';

/**
 * Chooses the data layer once, at the root. Both env vars present: the live
 * Supabase backend. Otherwise the in-memory demo, which needs no setup.
 *
 * `isSupabaseConfigured` is inlined at build time, so server and client always
 * agree and the unused branch is dead code.
 */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return isSupabaseConfigured ? (
    <SupabaseStoreProvider>{children}</SupabaseStoreProvider>
  ) : (
    <DemoStoreProvider>{children}</DemoStoreProvider>
  );
}
