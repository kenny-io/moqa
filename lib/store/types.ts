import type { ResponseConfig, WebhookEndpoint, WebhookRequest } from '@/lib/types';
import type { StoreUser } from './logic';

export type { StoreUser };

/** Every mutation resolves with a result; none of them throws. */
export interface ActionResult {
  error?: string;
}

export interface EndpointResult extends ActionResult {
  endpoint?: WebhookEndpoint;
}

export interface SignUpResult extends ActionResult {
  /** The account exists but has no session until its email is confirmed. */
  needsEmailConfirmation?: boolean;
}

export interface Credentials {
  email: string;
  password: string;
  /**
   * Turnstile token for the email forms. Supabase Auth verifies it server-side
   * once CAPTCHA protection is enabled on the project; ignored in demo mode.
   */
  captchaToken?: string;
}

export type RequestsStatus = 'loading' | 'ready' | 'error';

/**
 * The one data contract the interface is built against. Two providers
 * implement it: `lib/demo/store.tsx` (in-memory, zero config) and
 * `lib/supabase/store.tsx` (auth, Postgres and realtime). `StoreProvider`
 * picks one at the root, so no screen knows which it is talking to beyond
 * `mode`.
 */
export interface MoqaStore {
  mode: 'demo' | 'live';

  /** `ready` once the session is resolved and, if signed in, endpoints loaded. */
  status: 'loading' | 'ready';
  /** Set when the endpoint list could not be loaded. */
  loadError: string | null;
  reloadEndpoints: () => void;

  user: StoreUser | null;
  signIn: (input: Credentials) => Promise<ActionResult>;
  signUp: (input: Credentials) => Promise<SignUpResult>;
  /** Live: resolves as the browser leaves for GitHub. Demo: signs in locally. */
  signInWithGitHub: () => Promise<ActionResult>;
  signOut: () => Promise<ActionResult>;
  /**
   * Mails a link that lands on the set-password page. Resolves without an
   * error whether or not the address has an account. Demo: sends nothing.
   */
  requestPasswordReset: (input: {
    email: string;
    captchaToken?: string;
  }) => Promise<ActionResult>;
  /** Sets the signed-in account's password. Demo: changes nothing. */
  updatePassword: (input: { password: string }) => Promise<ActionResult>;

  /** The signed-in user's endpoints, newest first. */
  endpoints: WebhookEndpoint[];
  /** Captured requests for an endpoint, newest first. */
  requestsFor: (endpointId: string) => WebhookRequest[];
  /** Whether `requestsFor` is trustworthy yet for this endpoint. */
  requestsStatusFor: (endpointId: string) => RequestsStatus;
  /** Total captured requests; `null` while it is not known. */
  requestCountFor: (endpointId: string) => number | null;
  reloadRequests: (endpointId: string) => void;

  createEndpoint: (input: { name: string; isPrivate: boolean }) => Promise<EndpointResult>;
  deleteEndpoint: (id: string) => Promise<ActionResult>;
  updateResponseConfig: (id: string, config: ResponseConfig) => Promise<EndpointResult>;

  /** Demo: fabricates an arrival. Live: POSTs to the endpoint's real URL. */
  sendTestRequest: (endpointId: string) => Promise<ActionResult>;

  /** False where captured requests cannot be deleted (live: no DELETE policy). */
  canClearRequests: boolean;
  clearRequests: (endpointId: string) => void;

  /** Ids that landed within the last `LANDING_WINDOW_MS` — the arrival highlight. */
  freshRequestIds: string[];

  /** Whether arrivals are being applied ("Listening") or held back ("Paused"). */
  isLive: boolean;
  setLive: (live: boolean) => void;

  /**
   * Names the endpoint the inspector is showing; returns the release. Demo
   * streams simulated traffic at it, live loads its requests and subscribes to
   * realtime. Call it through `useLiveRequests`.
   */
  watchRequests: (endpointId: string) => () => void;
}
