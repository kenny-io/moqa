'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';
import type { WebhookEndpoint, WebhookRequest } from '@/lib/types';
import { getAuthConfig, getPasswordResetRedirect } from '@/lib/auth-config';
import { getSupabase } from '@/lib/supabase';
import { MoqaStoreContext } from '@/lib/store/context';
import {
  ACCOUNT_EXISTS_MESSAGE,
  LANDING_WINDOW_MS,
  REQUEST_PAGE_SIZE,
  buildEndpointInsert,
  buildTestRequest,
  formatToken,
  isRepeatedSignUp,
  isResetRateLimit,
  mapEndpointRow,
  mapRequestRow,
  mapRows,
  mergeRequests,
  signInErrorMessage,
  signUpErrorMessage,
  testRequestError,
  userFromAuth,
} from '@/lib/store/logic';
import type { MoqaStore, RequestsStatus, StoreUser } from '@/lib/store/types';

/**
 * The live implementation of `MoqaStore`: Supabase auth, the
 * `webhook_endpoints` / `webhook_requests` tables, and a realtime channel for
 * the endpoint the inspector is showing.
 *
 * `StoreProvider` mounts this only when both Supabase env vars are present.
 * Nothing touches the client during render — every call is in an effect or a
 * handler — so the server render is inert.
 *
 * Tenant boundary: never rely on row-level security alone. Every endpoint
 * query and mutation here filters by the session's `user_id` itself, and
 * requests are only ever read for endpoint ids that came out of that filtered
 * list.
 */

interface RequestLog {
  requests: WebhookRequest[];
  status: RequestsStatus;
  /** The fetch hit the page size, so older requests exist that are not held. */
  truncated: boolean;
}

const UNEXPECTED = 'Something went wrong. Try again.';
const SESSION_EXPIRED = 'Your session has ended. Sign in again to continue.';

/** If realtime has not delivered a sent test request by now, refetch instead. */
const TEST_ARRIVAL_GRACE_MS = 2500;

function sameUser(a: StoreUser | null, b: StoreUser | null) {
  if (a === null || b === null) return a === b;
  return a.id === b.id && a.email === b.email && a.name === b.name;
}

function newToken() {
  return formatToken(crypto.getRandomValues(new Uint8Array(16)));
}

export function SupabaseStoreProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<StoreUser | null>(null);
  const userId = user?.id ?? null;

  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([]);
  /** The user whose endpoint list (or load failure) is currently held. */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [logs, setLogs] = useState<Record<string, RequestLog>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [freshRequestIds, setFreshRequestIds] = useState<string[]>([]);
  const [isLive, setLive] = useState(true);
  const [watchedId, setWatchedId] = useState<string | null>(null);
  const [requestsReloadKey, setRequestsReloadKey] = useState(0);

  // Handlers and channel callbacks read the latest state without re-binding.
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const endpointsRef = useRef(endpoints);
  endpointsRef.current = endpoints;
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const isLiveRef = useRef(isLive);
  isLiveRef.current = isLive;

  const freshTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const pendingTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  /** Arrivals applied per endpoint, so a sent test can tell whether it landed. */
  const arrivalSeq = useRef<Record<string, number>>({});

  useEffect(() => {
    const fresh = freshTimers.current;
    const pending = pendingTimers.current;
    return () => {
      fresh.forEach((timer) => clearTimeout(timer));
      pending.forEach((timer) => clearTimeout(timer));
      fresh.clear();
      pending.clear();
    };
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Session                                                                   */
  /* ------------------------------------------------------------------------ */

  const applySession = useCallback((session: Session | null) => {
    const next = session?.user ? userFromAuth(session.user) : null;
    setUser((current) => (sameUser(current, next) ? current : next));
    setAuthReady(true);
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) applySession(data.session);
      })
      .catch((error) => {
        console.error('Error reading session:', error);
        if (active) applySession(null);
      });

    // Only state is set here: calling Supabase from inside this callback can
    // deadlock the auth client. Data loads hang off `userId` in effects below.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) applySession(session);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [applySession]);

  /* ------------------------------------------------------------------------ */
  /* Endpoints                                                                 */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    // A different user (or none): nothing held so far belongs on screen.
    setEndpoints([]);
    setLogs({});
    setCounts({});
    setFreshRequestIds([]);
    setLoadError(null);
    setLoadedFor(null);
    arrivalSeq.current = {};
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabase();
    let cancelled = false;

    const loadCounts = (ids: string[]) =>
      Promise.all(
        ids.map(async (id) => {
          const { count, error } = await supabase
            .from('webhook_requests')
            .select('*', { count: 'exact', head: true })
            .eq('endpoint_id', id);
          if (cancelled || error || typeof count !== 'number') return;
          setCounts((prev) => ({ ...prev, [id]: count }));
        })
      );

    (async () => {
      try {
        const { data, error } = await supabase
          .from('webhook_endpoints')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });
        if (cancelled) return;

        if (error) {
          console.error('Error loading endpoints:', error);
          setLoadError('Your endpoints could not be loaded.');
          setLoadedFor(userId);
          return;
        }

        const list = mapRows(data, mapEndpointRow);
        setEndpoints(list);
        setLoadError(null);
        setLoadedFor(userId);
        await loadCounts(list.map((endpoint) => endpoint.id));
      } catch (error) {
        if (cancelled) return;
        console.error('Error loading endpoints:', error);
        setLoadError('Your endpoints could not be loaded.');
        setLoadedFor(userId);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  const reloadEndpoints = useCallback(() => {
    setLoadedFor(null);
    setLoadError(null);
    setReloadKey((key) => key + 1);
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Requests                                                                  */
  /* ------------------------------------------------------------------------ */

  const fetchRequests = useCallback(async (endpointId: string) => {
    const owner = userIdRef.current;
    if (!owner) return;

    setLogs((prev) => {
      const current = prev[endpointId];
      // Rows already on screen stay there while they are refreshed.
      if (current && current.status === 'ready') return prev;
      return {
        ...prev,
        [endpointId]: {
          requests: current?.requests ?? [],
          status: 'loading',
          truncated: current?.truncated ?? false,
        },
      };
    });

    let rows: WebhookRequest[] | null = null;
    try {
      const { data, error } = await getSupabase()
        .from('webhook_requests')
        .select('*')
        .eq('endpoint_id', endpointId)
        .order('timestamp', { ascending: false })
        .limit(REQUEST_PAGE_SIZE);
      if (error) console.error('Error loading requests:', error);
      else rows = mapRows(data, mapRequestRow);
    } catch (error) {
      console.error('Error loading requests:', error);
    }

    // Signed out, or someone else signed in, while this was in flight.
    if (userIdRef.current !== owner) return;
    // Deleted while this was in flight: do not bring its log back.
    if (!endpointsRef.current.some((endpoint) => endpoint.id === endpointId)) return;

    setLogs((prev) => {
      const current = prev[endpointId];
      if (rows === null) {
        // A failed refresh keeps what is already shown.
        if (current && current.status === 'ready') return prev;
        return {
          ...prev,
          [endpointId]: {
            requests: current?.requests ?? [],
            status: 'error',
            truncated: current?.truncated ?? false,
          },
        };
      }
      return {
        ...prev,
        [endpointId]: {
          requests: mergeRequests(current?.requests ?? [], rows),
          status: 'ready',
          truncated: rows.length >= REQUEST_PAGE_SIZE || (current?.truncated ?? false),
        },
      };
    });
  }, []);

  const applyArrival = useCallback((endpointId: string, request: WebhookRequest) => {
    // The same row can arrive by realtime and by a refetch; list it once.
    if (logsRef.current[endpointId]?.requests.some((r) => r.id === request.id)) return;

    arrivalSeq.current[endpointId] = (arrivalSeq.current[endpointId] ?? 0) + 1;

    setLogs((prev) => {
      const current = prev[endpointId];
      return {
        ...prev,
        [endpointId]: {
          requests: mergeRequests(current?.requests ?? [], [request]),
          // Still `loading` if the first fetch has not answered yet.
          status: current?.status ?? 'loading',
          truncated: current?.truncated ?? false,
        },
      };
    });
    setCounts((prev) =>
      prev[endpointId] === undefined
        ? prev
        : { ...prev, [endpointId]: prev[endpointId] + 1 }
    );

    // Fresh only for as long as the arrival highlight runs.
    setFreshRequestIds((prev) => [request.id, ...prev]);
    const timer = setTimeout(() => {
      freshTimers.current.delete(timer);
      setFreshRequestIds((prev) => prev.filter((id) => id !== request.id));
    }, LANDING_WINDOW_MS);
    freshTimers.current.add(timer);
  }, []);

  // The inspector's endpoint: load its requests, and while listening hold a
  // realtime channel open for inserts. Pausing drops the channel; resuming
  // re-runs this, which refetches and then subscribes again.
  useEffect(() => {
    if (!watchedId || !userId || loadedFor !== userId) return;
    // Only ever read requests for an endpoint from this user's own list.
    if (!endpointsRef.current.some((endpoint) => endpoint.id === watchedId)) return;

    const alreadyLoaded = logsRef.current[watchedId]?.status === 'ready';
    if (isLive || !alreadyLoaded) void fetchRequests(watchedId);
    if (!isLive) return;

    const supabase = getSupabase();
    let cancelled = false;
    let joined = false;

    const channel = supabase
      .channel(`webhook_requests_${watchedId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'webhook_requests',
          filter: `endpoint_id=eq.${watchedId}`,
        },
        (payload) => {
          if (cancelled) return;
          const request = mapRequestRow(payload.new);
          if (request) applyArrival(watchedId, request);
        }
      )
      .subscribe((status) => {
        if (cancelled) return;
        if (status === 'SUBSCRIBED') {
          // A re-join after a dropped connection: fill in whatever was missed.
          if (joined) void fetchRequests(watchedId);
          joined = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`Realtime channel for ${watchedId}: ${status}`);
        }
      });

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [watchedId, userId, loadedFor, isLive, requestsReloadKey, fetchRequests, applyArrival]);

  const watchRequests = useCallback<MoqaStore['watchRequests']>((endpointId) => {
    setWatchedId(endpointId);
    return () => setWatchedId((current) => (current === endpointId ? null : current));
  }, []);

  const reloadRequests = useCallback((endpointId: string) => {
    setLogs((prev) => {
      const current = prev[endpointId];
      if (!current || current.status !== 'error') return prev;
      return { ...prev, [endpointId]: { ...current, status: 'loading' } };
    });
    setRequestsReloadKey((key) => key + 1);
  }, []);

  const requestsFor = useCallback(
    (endpointId: string) => logs[endpointId]?.requests ?? EMPTY_REQUESTS,
    [logs]
  );

  const requestsStatusFor = useCallback(
    (endpointId: string): RequestsStatus => logs[endpointId]?.status ?? 'loading',
    [logs]
  );

  const requestCountFor = useCallback(
    (endpointId: string) => {
      const log = logs[endpointId];
      // Every request is held: the list is the count.
      if (log && log.status === 'ready' && !log.truncated) return log.requests.length;
      const counted = counts[endpointId];
      if (counted === undefined) return null;
      return Math.max(counted, log?.requests.length ?? 0);
    },
    [logs, counts]
  );

  /* ------------------------------------------------------------------------ */
  /* Auth actions                                                              */
  /* ------------------------------------------------------------------------ */

  const signIn = useCallback<MoqaStore['signIn']>(
    async ({ email, password, captchaToken }) => {
      try {
        const { data, error } = await getSupabase().auth.signInWithPassword({
          email,
          password,
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (error) return { error: signInErrorMessage(error, UNEXPECTED) };
        if (!data.session) return { error: 'Sign-in did not start a session. Try again.' };
        applySession(data.session);
        return {};
      } catch (error) {
        console.error('Error signing in:', error);
        return { error: UNEXPECTED };
      }
    },
    [applySession]
  );

  const signUp = useCallback<MoqaStore['signUp']>(
    async ({ email, password, captchaToken }) => {
      try {
        const { data, error } = await getSupabase().auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: getAuthConfig().redirectTo,
            ...(captchaToken ? { captchaToken } : {}),
          },
        });
        if (error) return { error: signUpErrorMessage(error, UNEXPECTED) };
        // Nothing was created and no mail went out: say so, not "check your inbox".
        if (isRepeatedSignUp(data)) return { error: ACCOUNT_EXISTS_MESSAGE };
        // No session means the project confirms email addresses first.
        if (!data.session) return { needsEmailConfirmation: true };
        applySession(data.session);
        return {};
      } catch (error) {
        console.error('Error signing up:', error);
        return { error: UNEXPECTED };
      }
    },
    [applySession]
  );

  const signInWithGitHub = useCallback<MoqaStore['signInWithGitHub']>(async () => {
    try {
      const { error } = await getSupabase().auth.signInWithOAuth({
        provider: 'github',
        options: getAuthConfig(),
      });
      return error ? { error: error.message } : {};
    } catch (error) {
      console.error('Error signing in with GitHub:', error);
      return { error: UNEXPECTED };
    }
  }, []);

  const signOut = useCallback<MoqaStore['signOut']>(async () => {
    try {
      const { error } = await getSupabase().auth.signOut();
      return error ? { error: error.message } : {};
    } catch (error) {
      console.error('Error signing out:', error);
      return { error: UNEXPECTED };
    }
  }, []);

  const requestPasswordReset = useCallback<MoqaStore['requestPasswordReset']>(
    async ({ email, captchaToken }) => {
      try {
        // Supabase answers the same way for an address with no account, so a
        // missing error here says nothing about whether one exists.
        const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
          redirectTo: getPasswordResetRedirect(),
          ...(captchaToken ? { captchaToken } : {}),
        });
        if (!error) return {};
        // A rate limit is only ever applied to an address that has an account,
        // so reporting it would answer the question the page refuses to.
        if (isResetRateLimit(error)) return {};
        // Anything else (a refused bot check, the network) in Supabase's words.
        return { error: error.message || UNEXPECTED };
      } catch (error) {
        console.error('Error requesting a password reset:', error);
        return { error: UNEXPECTED };
      }
    },
    []
  );

  const updatePassword = useCallback<MoqaStore['updatePassword']>(
    async ({ password }) => {
      try {
        const { error } = await getSupabase().auth.updateUser({ password });
        // Supabase's own wording is the useful one here ("New password should
        // be different from the old password.", a weak-password rejection).
        return error ? { error: error.message || UNEXPECTED } : {};
      } catch (error) {
        console.error('Error updating password:', error);
        return { error: UNEXPECTED };
      }
    },
    []
  );

  /* ------------------------------------------------------------------------ */
  /* Endpoint mutations                                                        */
  /* ------------------------------------------------------------------------ */

  /** The session's user id, read fresh for every write as the filter value. */
  const sessionUserId = useCallback(async () => {
    const { data, error } = await getSupabase().auth.getSession();
    if (error || !data.session) return null;
    return data.session.user.id;
  }, []);

  const createEndpoint = useCallback<MoqaStore['createEndpoint']>(
    async ({ name, isPrivate }) => {
      try {
        const owner = await sessionUserId();
        if (!owner) return { error: SESSION_EXPIRED };

        const payload = buildEndpointInsert({
          id: uuidv4(),
          name,
          isPrivate,
          userId: owner,
          token: newToken(),
        });
        const { data, error } = await getSupabase()
          .from('webhook_endpoints')
          .insert(payload)
          .select()
          .single();
        if (error) {
          console.error('Error creating endpoint:', error);
          return { error: 'The endpoint could not be created. Try again.' };
        }

        const endpoint = mapEndpointRow(data);
        if (!endpoint) return { error: 'The endpoint could not be created. Try again.' };

        setEndpoints((prev) => [endpoint, ...prev.filter((e) => e.id !== endpoint.id)]);
        setCounts((prev) => ({ ...prev, [endpoint.id]: 0 }));
        return { endpoint };
      } catch (error) {
        console.error('Error creating endpoint:', error);
        return { error: UNEXPECTED };
      }
    },
    [sessionUserId]
  );

  const deleteEndpoint = useCallback<MoqaStore['deleteEndpoint']>(
    async (id) => {
      try {
        const owner = await sessionUserId();
        if (!owner) return { error: SESSION_EXPIRED };

        // `select` returns the deleted rows: a delete that RLS filtered to
        // nothing reports no error, and must not be shown as a success.
        const { data, error } = await getSupabase()
          .from('webhook_endpoints')
          .delete()
          .eq('id', id)
          .eq('user_id', owner)
          .select('id');
        if (error || !Array.isArray(data) || data.length === 0) {
          console.error('Error deleting endpoint:', error ?? 'no row was deleted');
          return { error: 'The endpoint could not be deleted. Try again.' };
        }

        setEndpoints((prev) => prev.filter((endpoint) => endpoint.id !== id));
        setLogs((prev) => {
          if (!(id in prev)) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
        setCounts((prev) => {
          if (!(id in prev)) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
        return {};
      } catch (error) {
        console.error('Error deleting endpoint:', error);
        return { error: UNEXPECTED };
      }
    },
    [sessionUserId]
  );

  const updateResponseConfig = useCallback<MoqaStore['updateResponseConfig']>(
    async (id, config) => {
      try {
        const owner = await sessionUserId();
        if (!owner) return { error: SESSION_EXPIRED };

        const { data, error } = await getSupabase()
          .from('webhook_endpoints')
          .update({ response_config: config })
          .eq('id', id)
          .eq('user_id', owner)
          .select()
          .single();
        if (error) {
          console.error('Error updating response config:', error);
          return { error: 'The response could not be saved. Try again.' };
        }

        const endpoint = mapEndpointRow(data);
        if (!endpoint) return { error: 'The response could not be saved. Try again.' };

        setEndpoints((prev) => prev.map((e) => (e.id === id ? endpoint : e)));
        return { endpoint };
      } catch (error) {
        console.error('Error updating response config:', error);
        return { error: UNEXPECTED };
      }
    },
    [sessionUserId]
  );

  /* ------------------------------------------------------------------------ */
  /* Test request                                                              */
  /* ------------------------------------------------------------------------ */

  const sendTestRequest = useCallback<MoqaStore['sendTestRequest']>(
    async (endpointId) => {
      const endpoint = endpointsRef.current.find((e) => e.id === endpointId);
      if (!endpoint) return { error: 'This endpoint no longer exists.' };

      const configured = endpoint.response_config.status_code;
      const { url, init } = buildTestRequest(endpoint, new Date().toISOString());
      const seqBefore = arrivalSeq.current[endpointId] ?? 0;

      let response: Response;
      try {
        response = await fetch(url, {
          ...init,
          cache: 'no-store',
          // The endpoint records every header it is sent. Without this the
          // browser would attach the session cookies and they would be stored.
          credentials: 'omit',
          // A scripted 3xx must be read as-is, not followed.
          redirect: 'manual',
        });
      } catch (error) {
        console.error('Error sending test request:', error);
        return { error: 'The request could not be sent. Check your connection and try again.' };
      }

      const redirected = response.type === 'opaqueredirect';
      const failure = redirected
        ? configured >= 300 && configured < 400
          ? null
          : 'The endpoint replied with a redirect it is not set to return.'
        : testRequestError(response.status, configured);
      if (failure) return { error: failure };

      // The row normally arrives over realtime. While paused nothing is being
      // listened to, so fetch it; while listening, fall back to a fetch only
      // if realtime has not delivered it after a short grace period.
      if (!isLiveRef.current) {
        void fetchRequests(endpointId);
      } else {
        const timer = setTimeout(() => {
          pendingTimers.current.delete(timer);
          if ((arrivalSeq.current[endpointId] ?? 0) === seqBefore) {
            void fetchRequests(endpointId);
          }
        }, TEST_ARRIVAL_GRACE_MS);
        pendingTimers.current.add(timer);
      }
      return {};
    },
    [fetchRequests]
  );

  /* ------------------------------------------------------------------------ */

  const ready = authReady && (userId === null || loadedFor === userId);
  const visibleEndpoints = userId !== null && loadedFor === userId ? endpoints : EMPTY_ENDPOINTS;

  const value = useMemo<MoqaStore>(
    () => ({
      mode: 'live',
      status: ready ? 'ready' : 'loading',
      loadError,
      reloadEndpoints,
      user,
      signIn,
      signUp,
      signInWithGitHub,
      signOut,
      requestPasswordReset,
      updatePassword,
      endpoints: visibleEndpoints,
      requestsFor,
      requestsStatusFor,
      requestCountFor,
      reloadRequests,
      createEndpoint,
      deleteEndpoint,
      updateResponseConfig,
      sendTestRequest,
      // Production has no DELETE policy on `webhook_requests`.
      canClearRequests: false,
      clearRequests: noop,
      freshRequestIds,
      isLive,
      setLive,
      watchRequests,
    }),
    [
      ready,
      loadError,
      reloadEndpoints,
      user,
      signIn,
      signUp,
      signInWithGitHub,
      signOut,
      requestPasswordReset,
      updatePassword,
      visibleEndpoints,
      requestsFor,
      requestsStatusFor,
      requestCountFor,
      reloadRequests,
      createEndpoint,
      deleteEndpoint,
      updateResponseConfig,
      sendTestRequest,
      freshRequestIds,
      isLive,
      watchRequests,
    ]
  );

  return (
    <MoqaStoreContext.Provider value={value}>{children}</MoqaStoreContext.Provider>
  );
}

const EMPTY_REQUESTS: WebhookRequest[] = [];
const EMPTY_ENDPOINTS: WebhookEndpoint[] = [];
const noop = () => {};
