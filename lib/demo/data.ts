import type { WebhookEndpoint, WebhookRequest } from '@/lib/types';

/**
 * Seeded demo data.
 *
 * This build runs without Supabase (no credentials on this machine, Docker
 * unavailable), so the UI is driven by this seed plus the in-memory store in
 * `./store.tsx`. Payloads are modelled on the real shape of each provider's
 * webhooks so the inspector is exercised with honest data.
 *
 * Every value here is illustrative demo content, not a real account.
 */

export const DEMO_USER = {
  id: 'demo-user',
  email: 'dev@moqa.local',
  name: 'Demo Developer',
};

// A fixed instant, safely in the past. It must not be `Date.now()` (server and
// client would disagree and hydration would mismatch) and must never be in the
// future, or live arrivals stamped with the real clock sort below the seed.
const now = Date.UTC(2026, 10, 28, 14, 32, 0);
const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();

export const DEMO_ENDPOINTS: WebhookEndpoint[] = [
  {
    id: 'a1f3c2d4-5e6b-4a7c-8d9e-0f1a2b3c4d5e',
    name: 'Stripe · payments',
    url: '/api/webhook/a1f3c2d4-5e6b-4a7c-8d9e-0f1a2b3c4d5e',
    created_at: ago(60 * 60 * 26),
    is_private: false,
    user_id: DEMO_USER.id,
    response_config: {
      status_code: 200,
      headers: {},
      body: '{\n  "received": true\n}',
      content_type: 'application/json',
      delay: 0,
    },
  },
  {
    id: 'b2e4d3c5-6f7a-4b8d-9e0f-1a2b3c4d5e6f',
    name: 'GitHub · push events',
    url: '/api/webhook/b2e4d3c5-6f7a-4b8d-9e0f-1a2b3c4d5e6f',
    created_at: ago(60 * 60 * 72),
    is_private: true,
    auth_token: 'mq_sk_7f3a91c4e85b42d6a0f9c2e7b1d84a63',
    user_id: DEMO_USER.id,
    response_config: {
      status_code: 202,
      headers: { 'X-Moqa-Handled': 'true' },
      body: '{\n  "queued": true\n}',
      content_type: 'application/json',
      delay: 0,
    },
  },
  {
    id: 'c3d5e4f6-7a8b-4c9e-0f1a-2b3c4d5e6f7a',
    name: 'Retry simulator · 503',
    url: '/api/webhook/c3d5e4f6-7a8b-4c9e-0f1a-2b3c4d5e6f7a',
    created_at: ago(60 * 60 * 5),
    is_private: false,
    user_id: DEMO_USER.id,
    response_config: {
      status_code: 503,
      headers: { 'Retry-After': '30' },
      body: '{\n  "error": "upstream_unavailable"\n}',
      content_type: 'application/json',
      delay: 3,
    },
  },
];

const stripeHeaders = (id: string) => ({
  host: 'moqa.local',
  'content-type': 'application/json',
  'user-agent': 'Stripe/1.0 (+https://stripe.com/docs/webhooks)',
  'stripe-signature': `t=1764513120,v1=${id}`,
  accept: '*/*',
});

export const DEMO_REQUESTS: WebhookRequest[] = [
  {
    id: 'req-0001',
    endpoint_id: DEMO_ENDPOINTS[0].id,
    method: 'POST',
    headers: stripeHeaders('5f2b8c1d9a4e7036'),
    query_params: {},
    source_ip: '54.187.174.169',
    timestamp: ago(42),
    body: JSON.stringify({
      id: 'evt_1QdK2mF8pLq3Nw',
      object: 'event',
      type: 'payment_intent.succeeded',
      created: 1764513078,
      livemode: false,
      data: {
        object: {
          id: 'pi_3QdK2mF8pLq3Nw0a1XyZ',
          object: 'payment_intent',
          amount: 4800,
          currency: 'usd',
          status: 'succeeded',
          customer: 'cus_RLm9TxQpV2',
          description: 'Moqa Pro — monthly',
        },
      },
    }),
  },
  {
    id: 'req-0002',
    endpoint_id: DEMO_ENDPOINTS[0].id,
    method: 'POST',
    headers: stripeHeaders('8b1e4f7c2d9a6053'),
    query_params: { attempt: '1' },
    source_ip: '54.187.205.235',
    timestamp: ago(60 * 7),
    body: JSON.stringify({
      id: 'evt_1QdJx9F8pLq3Nw',
      object: 'event',
      type: 'charge.refunded',
      created: 1764512701,
      livemode: false,
      data: {
        object: {
          id: 'ch_3QdJx9F8pLq3Nw0a',
          object: 'charge',
          amount: 4800,
          amount_refunded: 4800,
          currency: 'usd',
          refunded: true,
        },
      },
    }),
  },
  {
    id: 'req-0003',
    endpoint_id: DEMO_ENDPOINTS[0].id,
    method: 'GET',
    headers: {
      host: 'moqa.local',
      'user-agent': 'curl/8.7.1',
      accept: '*/*',
    },
    query_params: { ping: 'true', source: 'healthcheck' },
    source_ip: '127.0.0.1',
    timestamp: ago(60 * 31),
    body: '',
  },
  {
    id: 'req-0004',
    endpoint_id: DEMO_ENDPOINTS[1].id,
    method: 'POST',
    headers: {
      host: 'moqa.local',
      'content-type': 'application/json',
      'user-agent': 'GitHub-Hookshot/f1a2b3c',
      'x-github-event': 'push',
      'x-github-delivery': '4f8c2a10-9d3b-11ef-8e7a-0242ac120002',
      'x-hub-signature-256': 'sha256=9c1f...a7e2',
      authorization: 'Bearer mq_sk_7f3a91c4e85b42d6a0f9c2e7b1d84a63',
    },
    query_params: {},
    source_ip: '140.82.115.198',
    timestamp: ago(60 * 64),
    body: JSON.stringify({
      ref: 'refs/heads/main',
      before: '3f2a9c1e8b7d604a',
      after: '7e1d4c9f2a8b3056',
      repository: {
        full_name: 'kenny-io/moqa',
        private: false,
        default_branch: 'main',
      },
      pusher: { name: 'kenny-io', email: 'dev@moqa.local' },
      commits: [
        {
          id: '7e1d4c9f2a8b3056',
          message: 'fix: show auth token for private endpoints',
          author: { name: 'kenny-io' },
        },
      ],
    }),
  },
  {
    id: 'req-0005',
    endpoint_id: DEMO_ENDPOINTS[1].id,
    method: 'DELETE',
    headers: {
      host: 'moqa.local',
      'user-agent': 'GitHub-Hookshot/f1a2b3c',
      'x-github-event': 'delete',
      authorization: 'Bearer mq_sk_7f3a91c4e85b42d6a0f9c2e7b1d84a63',
    },
    query_params: {},
    source_ip: '140.82.115.201',
    timestamp: ago(60 * 180),
    body: JSON.stringify({
      ref: 'refs/heads/feature/legacy-ui',
      ref_type: 'branch',
      repository: { full_name: 'kenny-io/moqa' },
    }),
  },
  {
    id: 'req-0006',
    endpoint_id: DEMO_ENDPOINTS[2].id,
    method: 'PUT',
    headers: {
      host: 'moqa.local',
      'content-type': 'application/xml',
      'user-agent': 'Shopify-Captain-Hook/2.1',
      'x-shopify-topic': 'orders/updated',
    },
    query_params: { retry: '3' },
    source_ip: '23.227.38.65',
    timestamp: ago(60 * 12),
    body: '<order>\n  <id>5821994401</id>\n  <financial_status>paid</financial_status>\n  <total_price>129.00</total_price>\n</order>',
  },
  {
    id: 'req-0007',
    endpoint_id: DEMO_ENDPOINTS[2].id,
    method: 'PATCH',
    headers: {
      host: 'moqa.local',
      'content-type': 'application/json',
      'user-agent': 'internal-svc/billing@2.4.1',
    },
    query_params: {},
    source_ip: '10.0.4.19',
    timestamp: ago(60 * 95),
    body: JSON.stringify({ subscription_id: 'sub_8812', seats: 14 }),
  },
];

/** Bodies used by the simulated live stream, so arrivals look real. */
export const DEMO_INCOMING_TEMPLATES: Array<{
  method: string;
  source_ip: string;
  headers: Record<string, string>;
  body: string;
}> = [
  {
    method: 'POST',
    source_ip: '54.187.174.169',
    headers: stripeHeaders('c4a7e2f1b8d93065'),
    body: JSON.stringify({
      id: 'evt_1QdK9pF8pLq3Nw',
      object: 'event',
      type: 'invoice.payment_succeeded',
      livemode: false,
      data: {
        object: {
          id: 'in_1QdK9pF8pLq3Nw',
          object: 'invoice',
          amount_paid: 2400,
          currency: 'usd',
          status: 'paid',
        },
      },
    }),
  },
  {
    method: 'POST',
    source_ip: '140.82.115.198',
    headers: {
      host: 'moqa.local',
      'content-type': 'application/json',
      'user-agent': 'GitHub-Hookshot/f1a2b3c',
      'x-github-event': 'pull_request',
    },
    body: JSON.stringify({
      action: 'opened',
      number: 412,
      pull_request: {
        title: 'feat: rebuild the inspector',
        user: { login: 'kenny-io' },
        additions: 1840,
        deletions: 967,
      },
    }),
  },
  {
    method: 'GET',
    source_ip: '127.0.0.1',
    headers: { host: 'moqa.local', 'user-agent': 'curl/8.7.1', accept: '*/*' },
    body: '',
  },
  {
    method: 'DELETE',
    source_ip: '23.227.38.65',
    headers: {
      host: 'moqa.local',
      'user-agent': 'Shopify-Captain-Hook/2.1',
      'x-shopify-topic': 'orders/cancelled',
    },
    body: JSON.stringify({ id: 5821994402, cancelled_at: '2026-11-28T14:33:12Z' }),
  },
  {
    method: 'PATCH',
    source_ip: '10.0.4.19',
    headers: {
      host: 'moqa.local',
      'content-type': 'application/json',
      'user-agent': 'internal-svc/billing@2.4.1',
    },
    body: JSON.stringify({ subscription_id: 'sub_8812', plan: 'pro_annual' }),
  },
];
