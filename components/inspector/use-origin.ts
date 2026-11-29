'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * `window.location.origin`, read safely: the server snapshot is empty and the
 * client snapshot is applied after hydration, so the markup never mismatches.
 */
export function useOrigin(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => ''
  );
}
