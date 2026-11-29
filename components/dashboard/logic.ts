import { formatDistanceStrict } from 'date-fns';

/**
 * Pure dashboard-shell logic, kept free of React and of the `@/` alias so it
 * can be exercised directly with `node --test` (see `__tests__/`).
 */

/** Below `lg` the dashboard is master/detail: one pane at a time. */
export type Pane = 'list' | 'detail';

/**
 * Which pane a narrow screen shows.
 *
 * - Still loading: the list, which is where the endpoints are about to appear.
 * - No endpoints at all: the main pane, because it carries the teaching empty
 *   state and the create action.
 * - Endpoints but nothing open (never opened, or the open one was deleted):
 *   the list, whatever `pane` says. There is nothing to show in the detail.
 * - Otherwise: whatever the user last asked for.
 */
export function showsDetailOnNarrow(input: {
  endpointCount: number;
  hasSelection: boolean;
  pane: Pane;
  /** The endpoint list is not known yet. */
  loading?: boolean;
}): boolean {
  // Zero endpoints means nothing until the list has loaded: stay on the list
  // (its skeleton) rather than flashing the "create your first" teaching state.
  if (input.loading) return false;
  if (input.endpointCount === 0) return true;
  return input.pane === 'detail' && input.hasSelection;
}

const AGE_UNIT: Record<string, string> = {
  xSeconds: 's',
  xMinutes: 'm',
  xHours: 'h',
  xDays: 'd',
  xMonths: 'mo',
  xYears: 'y',
};

export interface Age {
  /** Compact form for the tabular meta column: "5h", "3d", "now". */
  short: string;
  /** Spoken form for assistive tech and tooltips: "5 hours ago". */
  long: string;
}

/**
 * Relative age of a timestamp.
 *
 * Anything under a minute old reads "now": the list re-renders every 30s, so
 * a seconds figure would be stale more often than it was right. A timestamp
 * ahead of the clock (skew between whoever stamped it and this browser) also
 * reads "now" rather than as a negative or mirrored age.
 */
export function describeAge(iso: string, now: number): Age | null {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  if (then > now - 60_000) return { short: 'now', long: 'just now' };
  return {
    short: formatDistanceStrict(then, now, {
      locale: {
        formatDistance: (token, count) => `${count}${AGE_UNIT[token] ?? ''}`,
      },
    }),
    long: `${formatDistanceStrict(then, now)} ago`,
  };
}

export function requestCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'request' : 'requests'}`;
}
