'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** An action that answers faster than this never shows a pending state. */
const PENDING_AFTER_MS = 150;

/**
 * Runs one async action at a time and reports whether it is pending.
 *
 * `pending` only turns true once the action has outlasted a short delay. The
 * demo store answers within a microtask and the live one within a network
 * round trip; without the delay the first would flash a spinner (and briefly
 * disable the button under the user's cursor) on every click.
 */
export function usePendingAction() {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Resolves with the action's result, or `null` if one is already running. */
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | null> => {
    if (inFlight.current) return null;
    inFlight.current = true;
    const timer = setTimeout(() => {
      if (mounted.current) setPending(true);
    }, PENDING_AFTER_MS);
    try {
      return await action();
    } finally {
      clearTimeout(timer);
      inFlight.current = false;
      if (mounted.current) setPending(false);
    }
  }, []);

  /** True from the moment an action starts, before `pending` shows it. */
  const isBusy = useCallback(() => inFlight.current, []);

  return { pending, run, isBusy };
}
