'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ResponseConfig, WebhookEndpoint, WebhookRequest } from '@/lib/types';
import { MoqaStoreContext } from '@/lib/store/context';
import { LANDING_WINDOW_MS, defaultResponseConfig } from '@/lib/store/logic';
import type { MoqaStore, StoreUser } from '@/lib/store/types';
import {
  DEMO_ENDPOINTS,
  DEMO_INCOMING_TEMPLATES,
  DEMO_REQUESTS,
  DEMO_USER,
} from './data';

/**
 * In-memory demo store — the zero-config implementation of `MoqaStore`.
 *
 * Stands in for Supabase (auth + Postgres + realtime) so the whole interface is
 * operable with no credentials. `StoreProvider` mounts it whenever the Supabase
 * env vars are absent; with them present `lib/supabase/store.tsx` is mounted
 * instead and nothing here runs.
 *
 * Mutations are synchronous underneath but return promises, so screens are
 * written once against the async contract both providers share.
 */

const AUTH_KEY = 'moqa.demo.session';

function groupByEndpoint(requests: WebhookRequest[]) {
  return requests.reduce<Record<string, WebhookRequest[]>>((acc, request) => {
    (acc[request.endpoint_id] ||= []).push(request);
    return acc;
  }, {});
}

function uuid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function token() {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 32; i += 1) {
    out += hex[(Math.random() * 16) | 0];
  }
  return `mq_sk_${out}`;
}

const noop = () => {};

export function DemoStoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StoreUser | null>(null);
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>(() =>
    [...DEMO_ENDPOINTS].sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
  const [requests, setRequests] = useState<WebhookRequest[]>(DEMO_REQUESTS);
  const [freshRequestIds, setFreshRequestIds] = useState<string[]>([]);
  const [isLive, setLive] = useState(true);
  const [watchedId, setWatchedId] = useState<string | null>(null);
  const templateCursor = useRef(0);
  const freshTimers = useRef(new Set<ReturnType<typeof setTimeout>>());

  // Mutations answer from the latest list without waiting for a render.
  const endpointsRef = useRef(endpoints);
  endpointsRef.current = endpoints;

  // Restore the demo session so a refresh doesn't bounce you to sign-in.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(AUTH_KEY)) setUser(DEMO_USER);
    } catch {
      /* storage unavailable — stay signed out */
    }
  }, []);

  useEffect(() => {
    const timers = freshTimers.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  /** Any credentials are accepted: there is nothing to check them against. */
  const enter = useCallback((email?: string) => {
    setUser(email ? { ...DEMO_USER, email } : DEMO_USER);
    try {
      window.localStorage.setItem(AUTH_KEY, '1');
    } catch {
      /* non-fatal */
    }
  }, []);

  const signIn = useCallback<MoqaStore['signIn']>(
    async ({ email }) => {
      enter(email);
      return {};
    },
    [enter]
  );

  const signUp = useCallback<MoqaStore['signUp']>(
    async ({ email }) => {
      enter(email);
      return {};
    },
    [enter]
  );

  const signInWithGitHub = useCallback<MoqaStore['signInWithGitHub']>(async () => {
    enter();
    return {};
  }, [enter]);

  const signOut = useCallback<MoqaStore['signOut']>(async () => {
    setUser(null);
    try {
      window.localStorage.removeItem(AUTH_KEY);
    } catch {
      /* non-fatal */
    }
    return {};
  }, []);

  // There is no mail to send and no credential to change.
  const requestPasswordReset = useCallback<MoqaStore['requestPasswordReset']>(
    async () => ({}),
    []
  );

  const updatePassword = useCallback<MoqaStore['updatePassword']>(
    async () => ({}),
    []
  );

  const createEndpoint = useCallback<MoqaStore['createEndpoint']>(
    async ({ name, isPrivate }) => {
      const id = uuid();
      const endpoint: WebhookEndpoint = {
        id,
        name: name.trim(),
        url: `/api/webhook/${id}`,
        created_at: new Date().toISOString(),
        is_private: isPrivate,
        auth_token: isPrivate ? token() : undefined,
        user_id: DEMO_USER.id,
        response_config: defaultResponseConfig(),
      };
      setEndpoints((prev) => [endpoint, ...prev]);
      return { endpoint };
    },
    []
  );

  const deleteEndpoint = useCallback<MoqaStore['deleteEndpoint']>(async (id) => {
    setEndpoints((prev) => prev.filter((e) => e.id !== id));
    setRequests((prev) => prev.filter((r) => r.endpoint_id !== id));
    return {};
  }, []);

  const updateResponseConfig = useCallback<MoqaStore['updateResponseConfig']>(
    async (id: string, config: ResponseConfig) => {
      const current = endpointsRef.current.find((e) => e.id === id);
      if (!current) return { error: 'This endpoint no longer exists.' };
      const endpoint: WebhookEndpoint = { ...current, response_config: config };
      setEndpoints((prev) => prev.map((e) => (e.id === id ? endpoint : e)));
      return { endpoint };
    },
    []
  );

  /** Fires a fabricated inbound request at an endpoint. */
  const simulateRequest = useCallback((endpointId: string) => {
    const template =
      DEMO_INCOMING_TEMPLATES[templateCursor.current % DEMO_INCOMING_TEMPLATES.length];
    templateCursor.current += 1;

    const request: WebhookRequest = {
      id: `req-${uuid()}`,
      endpoint_id: endpointId,
      method: template.method,
      headers: template.headers,
      query_params: template.method === 'GET' ? { ping: 'true' } : {},
      body: template.body,
      source_ip: template.source_ip,
      timestamp: new Date().toISOString(),
    };

    setRequests((prev) => [request, ...prev]);
    setFreshRequestIds((prev) => [request.id, ...prev]);

    // The highlight belongs to the moment a request lands, so the id is fresh
    // only for as long as the highlight runs.
    const timer = setTimeout(() => {
      freshTimers.current.delete(timer);
      setFreshRequestIds((prev) => prev.filter((id) => id !== request.id));
    }, LANDING_WINDOW_MS);
    freshTimers.current.add(timer);
  }, []);

  const sendTestRequest = useCallback<MoqaStore['sendTestRequest']>(
    async (endpointId) => {
      simulateRequest(endpointId);
      return {};
    },
    [simulateRequest]
  );

  const clearRequests = useCallback((endpointId: string) => {
    setRequests((prev) => prev.filter((r) => r.endpoint_id !== endpointId));
  }, []);

  const watchRequests = useCallback<MoqaStore['watchRequests']>((endpointId) => {
    setWatchedId(endpointId);
    return () => setWatchedId((current) => (current === endpointId ? null : current));
  }, []);

  // The simulated inbound stream: one request every 7-13s at the endpoint the
  // inspector is showing, for as long as the stream is not paused.
  useEffect(() => {
    if (!watchedId || !isLive) return;

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        simulateRequest(watchedId);
        schedule();
      }, 7000 + Math.random() * 6000);
    };
    schedule();

    return () => clearTimeout(timer);
  }, [watchedId, isLive, simulateRequest]);

  const requestsByEndpoint = useMemo(() => {
    const grouped = groupByEndpoint(requests);
    Object.values(grouped).forEach((list) =>
      list.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    );
    return grouped;
  }, [requests]);

  const requestsFor = useCallback(
    (endpointId: string) => requestsByEndpoint[endpointId] ?? [],
    [requestsByEndpoint]
  );

  const requestCountFor = useCallback(
    (endpointId: string) => (requestsByEndpoint[endpointId] ?? []).length,
    [requestsByEndpoint]
  );

  const requestsStatusFor = useCallback(() => 'ready' as const, []);

  const value = useMemo<MoqaStore>(
    () => ({
      mode: 'demo',
      // The seed is synchronous: there is never anything to wait for.
      status: 'ready',
      loadError: null,
      reloadEndpoints: noop,
      user,
      signIn,
      signUp,
      signInWithGitHub,
      signOut,
      requestPasswordReset,
      updatePassword,
      endpoints,
      requestsFor,
      requestsStatusFor,
      requestCountFor,
      reloadRequests: noop,
      createEndpoint,
      deleteEndpoint,
      updateResponseConfig,
      sendTestRequest,
      canClearRequests: true,
      clearRequests,
      freshRequestIds,
      isLive,
      setLive,
      watchRequests,
    }),
    [
      user,
      signIn,
      signUp,
      signInWithGitHub,
      signOut,
      requestPasswordReset,
      updatePassword,
      endpoints,
      requestsFor,
      requestsStatusFor,
      requestCountFor,
      createEndpoint,
      deleteEndpoint,
      updateResponseConfig,
      sendTestRequest,
      clearRequests,
      freshRequestIds,
      isLive,
      watchRequests,
    ]
  );

  return (
    <MoqaStoreContext.Provider value={value}>{children}</MoqaStoreContext.Provider>
  );
}
