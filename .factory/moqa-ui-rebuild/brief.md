# Brief — Moqa UI rebuild

## User problem

Moqa works but looks like a scaffold: a grey wash, `border + shadow` ghost
cards, a three-up icon/heading/text grid standing in for a landing page,
gradient-text headings, and a dashboard that shows a developer less about their
payload than `curl` would. The owner wants it rebuilt as a credible,
minimalistic SaaS product and wants to see it running locally.

## Scope

Rebuild the presentation layer of every surface: `/`, `/docs`,
`/auth/sign-in`, `/auth/sign-up`, `/dashboard`.

**Fixed contracts — do not change:**
- `lib/types.ts` (`WebhookEndpoint`, `WebhookRequest`, `ResponseConfig`)
- `supabase/migrations/*.sql` schema
- the response behaviour of `POST /api/webhook/:id`

## Exclusions

- No schema, policy or data change in production.
- No new runtime dependencies.

## Scope change (owner, mid-feature)

The rebuild started as UI only on seeded demo data. The owner then asked for it
to be merged to the repo behind the live site, so the UI is now wired to
Supabase whenever both env vars are present (`lib/store`, task MOQA-C) and
keeps the demo store as the zero-config fallback. The landing page was also
redesigned at the owner's request (playable console hero, reply builder, spec
sheet).

## Decisions

- **Visual world:** see [DESIGN.md](../../DESIGN.md) — "The Instrument".
  Restrained neutrals, ink for primary action, signal orange for live/selection
  only, method + status colour as data encoding.
- **Themes:** light default, full dark mode via `next-themes`. The old build
  hard-pinned `forcedTheme="light"`; that is removed.
- **Fonts:** Inter (UI) + JetBrains Mono (data). Exo 2 dropped.
- **Tailwind:** `tailwind.config.js` deleted — it was shadowing the `.ts`
  config, so radii, the animate plugin and half the palette never built.
- **Demo data over empty states:** the dashboard seeds three endpoints and
  seven requests, plus a simulated live stream, so the inspector can be
  judged on real-looking payloads.

## Acceptance criteria

| ID | Criterion |
|---|---|
| AC1 | `npm run dev` boots with no env vars; no page throws |
| AC15 | With Supabase configured: sign-in, endpoint list (own rows only), create, live arrival, save response, delete and sign-out work against the real backend |
| AC16 | `next build` passes with and without Supabase env vars |
| AC2 | `/` sells the product by showing real request data, not a card grid; no eyebrow, no gradient text |
| AC3 | `/docs` is readable at 68ch with working in-page navigation and copyable curl commands |
| AC4 | `/auth/sign-in` and `/auth/sign-up` submit and land on `/dashboard` |
| AC5 | Dashboard lists endpoints; selecting one shows its requests |
| AC6 | A request's headers, body and query params are each inspectable and pretty-printed |
| AC7 | **The response body is typeable** — JSON is validated on blur/save, never per keystroke (old bug) |
| AC8 | A private endpoint **displays its bearer token** with a reveal + copy control (old bug) |
| AC9 | Create and delete an endpoint, both reflected immediately |
| AC10 | New requests arrive live and the arriving row is briefly highlighted |
| AC11 | Dark mode is complete on every surface — no unreadable text, no white panel in dark |
| AC12 | Keyboard focus is visible everywhere; dialogs trap and restore focus |
| AC13 | Usable at 390px wide: dashboard reflows, nothing overflows horizontally |
| AC14 | No element carries both a border and a shadow; shadows only on true overlays |

## Addendum: password reset and set-password (MOQA-P, 30 Nov 2026)

**Problem.** An account created through GitHub has no password, and nothing in
the app lets an owner set or recover one, so email sign-in is a dead end for
those accounts and for anyone who forgets a password.

**Scope.** A "Forgot password?" request page, a "set a new password" page
reached from the emailed link or from the account menu, the store methods
behind them, and the callback/middleware changes that let a recovery link land
on the new page. Demo mode simulates both without sending anything.

**Exclusions.** No change to Supabase settings, email templates or redirect
allow-list. No account-settings area beyond the single menu item.

**Decisions.**
- Recovery uses Supabase's default emailed link and the existing PKCE code
  exchange in `/auth/callback`. The link returns to the plain callback
  address (the hosted project matches return addresses exactly and rejects
  one with a query string); the callback recognises a recovery session from
  its token's `amr` claim. `next` is still honoured from a fixed allow-list
  (no open redirect) but the app's own links do not send it.
- The request page never reveals whether an address has an account.
- A signed-in owner can open the set-password page directly from the account
  menu, so setting a first password does not depend on email delivery.
- PKCE ties the link to the browser that requested it. A link opened elsewhere
  cannot be exchanged; the page says so and offers a new request.

| ID | Criterion |
|---|---|
| AC17 | Sign-in has a "Forgot password?" link to `/auth/forgot-password` |
| AC18 | Submitting an email there shows one neutral confirmation whether or not the address has an account. Rate limits are not shown, because the auth service only applies them to addresses that have one; other backend errors are shown inline |
| AC19 | Live: the emailed link, opened in the same browser, lands on `/auth/update-password` with a session |
| AC20 | Setting a password there (two matching fields, minimum 8) succeeds, lands on `/dashboard` signed in, and that password then works on the sign-in form |
| AC21 | A link that cannot be used (expired, reused, foreign browser) never shows the set-password form: signed out it lands on sign-in with a note, signed in the session is kept. `/auth/update-password` typed with no session shows an invalid-link state |
| AC22 | A signed-in owner reaches the same page from the account menu and can set or change a password |
| AC23 | `next` on `/auth/callback` only ever redirects to an allow-listed internal path; anything else goes to `/dashboard` |
| AC24 | The request form carries the Turnstile widget under the same rule as sign-in/sign-up and sends its token |
| AC25 | Demo mode: both pages work, say nothing is sent, and change nothing |
| AC26 | Both pages meet the existing floor: dark mode, visible focus, 390px, 16px inputs on phones, errors announced; typecheck, lint, tests, detector and both builds clean |

## Delivery

A review branch and pull request on `kenny-io/moqa`, not `main` (which deploys the live site), after AC15 is verified against the production project with the owner's sign-in.
