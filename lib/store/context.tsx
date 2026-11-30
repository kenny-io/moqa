'use client';

import { createContext, useContext, useEffect } from 'react';
import type { MoqaStore } from './types';

export const MoqaStoreContext = createContext<MoqaStore | null>(null);

export function useMoqaStore(): MoqaStore {
  const store = useContext(MoqaStoreContext);
  if (!store) {
    throw new Error('useMoqaStore must be used inside <StoreProvider>');
  }
  return store;
}

/**
 * Keeps one endpoint's request log live for as long as the caller is mounted.
 * The inspector calls this once; what "live" means is the provider's business.
 */
export function useLiveRequests(endpointId: string | null) {
  const { watchRequests } = useMoqaStore();

  useEffect(() => {
    if (!endpointId) return;
    return watchRequests(endpointId);
  }, [endpointId, watchRequests]);
}
