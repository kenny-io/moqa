# State — Moqa UI rebuild

Base revision: `330fc79`. Delivery: review branch `ui-rebuild` and a pull
request against `main`. `main` deploys the live site and is not pushed to.

## Tasks

| ID | Owner | Scope | Status |
|---|---|---|---|
| MOQA-F | PM | Design foundation, tokens, shared primitives, shell, demo data | verified |
| MOQA-A | factory-engineer | Marketing, docs, auth pages | verified |
| MOQA-B1 | factory-engineer | Dashboard shell, endpoint list, dialogs | verified |
| MOQA-B2 | factory-engineer | Inspector, request log and detail, response form | verified |
| MOQA-L | PM | Landing page redesign: playable console, reply builder, spec sheet | verified |
| MOQA-C | factory-engineer | Supabase wiring behind `lib/store`, demo fallback | verified |
| MOQA-T | PM | Turnstile on the email forms (inert until a site key is set) | verified locally with Cloudflare's test key; not activated |
| MOQA-QA | factory-qa | First independent pass (docs, auth, dashboard) | done, defects fixed |
| MOQA-QA2 | factory-qa | Second independent pass (final demo build, landing) | done, defects fixed |
| MOQA-P | factory-engineer | Password reset and set-password flow (AC17–AC26) | verified locally; not exercised on production |
| MOQA-QA3 | factory-qa | Independent pass and re-test on MOQA-P against a local auth service | done, defects fixed |

## How the pieces fit

- `lib/store` exposes one `MoqaStore` interface. `StoreProvider` mounts
  `lib/supabase/store.tsx` when both public Supabase variables are present and
  `lib/demo/store.tsx` otherwise. No screen imports Supabase directly.
- `middleware.ts` gates everything except `/`, `/docs`, `/auth/*` and
  `/api/webhook/*` when Supabase is configured, and does nothing otherwise.
- The inbound route prefers `SUPABASE_SERVICE_ROLE_KEY` and falls back to the
  anon key, so a deployment with only the two public variables behaves as
  before.
- `components/auth/turnstile.tsx` renders only when
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set and the backend is live.

## Release status

Released on 30 Nov 2026: merged into `main` as `5f74531` and deployed to the
custom domain. Core flow confirmed there (pages, redirects, GitHub sign-in,
the owner's real endpoint and requests). See `verification.md`, "Release".

## Activation steps that are the owner's

1. Done: pull request merged and deployed.
2. Turnstile, in this order: create the widget, set
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Netlify, deploy, and only then enable
   CAPTCHA protection in Supabase with the widget secret.
3. Optional hardening: set `SUPABASE_SERVICE_ROLE_KEY` in Netlify so the
   inbound route no longer depends on anonymous read access.

## Open items

- After sign-in the address bar keeps the spent `?code=…` (cosmetic; the
  host copies the query string onto the callback's redirect).
- Not exercised on the hosted project: creating or deleting an endpoint, and
  the email flows.
- `prefers-reduced-motion` was exercised through a stub, not real emulation.
- Long response delays (the form allows up to 60 s, as before) may exceed the
  host's function timeout.
- Response headers are stored but not editable in the dashboard.
- The repository's single migration predates later changes made directly on
  the hosted project; the repo is not a complete record of the live schema.
