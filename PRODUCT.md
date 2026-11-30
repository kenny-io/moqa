# PRODUCT.md — Moqa

> Derived from the repository (schema, routes, components, README) rather than a
> user interview: the user's brief was explicit ("minimalistic SaaS UI, show me
> the UI") and directed me to proceed. Product truth below is what the code
> already does, not invention.

## What it is

A webhook creation, testing and debugging service. A developer generates a
unique URL, points a third-party service at it, watches the requests arrive in
real time, and configures what Moqa sends back.

## Who uses it

A developer mid-integration — wiring up Stripe, GitHub, Shopify or an internal
service — who needs to see the actual payload a provider sends, and to make
their endpoint reply with a specific status, body or delay to test the
provider's retry and error handling.

Use scene: a second window beside a terminal and an editor, often for only a
few minutes at a time. Light by default; dark available and genuinely used.

## Core objects

**Endpoint** — `id`, `name`, `url`, `is_private`, `auth_token`,
`response_config`, `created_at`.

**Request** (captured) — `method`, `headers`, `query_params`, `body`,
`source_ip`, `timestamp`.

**ResponseConfig** — `status_code`, `headers`, `body`, `content_type`
(`application/json` | `text/plain` | `application/xml`), `delay` (seconds).

## Jobs to be done

1. Create an endpoint and copy its URL.
2. Watch requests land live, without refreshing.
3. Read one request's headers, body and query params, pretty-printed.
4. Script the response: status, content type, body, delay.
5. Protect an endpoint with a bearer token — and be able to **read that token**.
6. Delete an endpoint.

## Constraints

- Next.js 13 App Router, Tailwind, shadcn/ui, Lucide. React 18.
- `lib/types.ts` and the Supabase schema are fixed contracts.
- `POST /api/webhook/:id` response behaviour is a fixed contract.
- **This rebuild runs on seeded demo data.** Docker is unavailable and no
  Supabase credentials exist on this machine, and the user asked for UI only.
  The Supabase path stays in the tree behind the same interface.

## Known defects in the incumbent build

Carried into scope because they live in the UI being rebuilt:

1. `response-config.tsx` validates JSON on every keystroke and *rejects the
   edit*, so the response body is literally untypeable.
2. A private endpoint never displays its `auth_token`, so it cannot be called.
3. The realtime subscription callback closes over a stale `selectedRequest`.
4. `tailwind.config.js` shadows `tailwind.config.ts` (Tailwind 3.3 resolves
   `.js` first), so half the declared theme — radii, chart colours, the
   `tailwindcss-animate` plugin — never reached the build.
5. `middleware.ts` and `lib/supabase.ts` construct Supabase clients at module
   scope and crash the whole app when env vars are absent.
