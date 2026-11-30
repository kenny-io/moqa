# Moqa

Throwaway HTTP endpoints that show you every request in real time, and reply
exactly how you tell them to.

Point a provider at a generated URL, watch the requests land, read the headers
and payload, and script the status, body and delay your endpoint sends back —
so you can test a provider's retry and error handling without deploying
anything.

## Features

- Generate unique webhook URLs
- Real-time request inspection
- Scriptable responses: status code, headers, body, content type, delay
- Request history with full headers, body and query params
- Private endpoints protected by a bearer token
- Light and dark themes

## Tech stack

- **Framework** Next.js 13 (App Router), React 18, TypeScript
- **UI** Tailwind CSS + shadcn/ui + Lucide
- **Type** Inter (interface) + JetBrains Mono (data)
- **Backend** Supabase (Postgres + Auth + Realtime) — optional, see below

## Running it

### Demo mode (no setup)

```bash
npm install && npm run dev
```

Open <http://localhost:3000>. With no environment variables set, Moqa runs
against the seeded in-memory store in `lib/demo/`: three endpoints, a set of
captured requests modelled on real Stripe, GitHub and Shopify payload shapes,
and a simulated inbound stream. Every screen is fully operable — create and
delete endpoints, inspect payloads, edit response config — but nothing
persists across a reload and `POST /api/webhook/:id` returns `503 demo_mode`
rather than capturing real traffic.

Any email and password will sign you in.

### With a real backend

Moqa switches to Supabase by itself as soon as both public variables are
present: `StoreProvider` in `lib/store` mounts the live store instead of the
demo one, the middleware starts requiring a session for `/dashboard`, and the
demo notes disappear. No code change is involved.

1. Create a project at [supabase.com](https://supabase.com).
2. Enable Email Auth under **Authentication → Providers** (and GitHub, if you
   want the GitHub button to work). Add `<your origin>/auth/callback` to the
   redirect allow-list.
3. Run `supabase/migrations/20250102194523_divine_wind.sql` in the SQL editor.
4. Create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

5. Restart the dev server.

> **The inbound webhook route needs to read endpoints without a session.**
> Set `SUPABASE_SERVICE_ROLE_KEY` for it. The key is read only in
> `lib/supabase-server.ts` and never reaches the browser. Without it the route
> falls back to the anon key, which only works if your policies let anonymous
> clients read `webhook_endpoints`; prefer the service-role key and keep that
> table readable by its owner only.

Every endpoint query the dashboard makes is filtered by the signed-in user's
id as well as by RLS. Realtime needs `webhook_requests` in the
`supabase_realtime` publication (the migration adds it).

### Bot protection on the email forms

The email sign-in and sign-up forms carry a Cloudflare Turnstile check, and
Supabase Auth verifies the token server-side. It is inert until a site key is
set, and GitHub sign-in does not go through it.

1. Create a Turnstile widget in Cloudflare for your domain (plus `localhost`).
2. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` to the widget's site key and deploy.
3. **Only after that deploy is live**, enable CAPTCHA protection in Supabase
   (**Authentication → Attack Protection**), choose Turnstile and paste the
   widget's secret key.

The order matters: once the check is enabled, Supabase rejects any email
sign-in or sign-up that arrives without a token, so a build that does not send
one stops working the moment step 3 is done. The secret key belongs only in
Supabase; it is never an environment variable of this app.

### Resetting or setting a password

**Forgot password?** on the sign-in page mails a recovery link (the form
carries the same Turnstile check as the other email forms). The link returns
through `/auth/callback?next=/auth/update-password` and lands on a page that
sets a new password; a signed-in owner reaches the same page from **Change
password** in the account menu, which is how an account created through GitHub
gets its first one. The link must be opened in the browser that requested it,
because the PKCE code exchange needs the verifier stored there. It also works
only once and expires; in any of those cases the page says so and offers a new
request. If a link lands on the dashboard instead, the auth service did not
accept this origin's callback as a redirect and fell back to its site URL; the
owner is signed in and can still use **Change password**.

### Sending a test request

```bash
curl -X POST -H "Content-Type: application/json" -d '{"test":"Hello World"}' http://localhost:3000/api/webhook/{id}
```

For a private endpoint, add its token:

```bash
curl -X POST -H "Content-Type: application/json" -H "Authorization: Bearer {token}" -d '{"test":"Hello World"}' http://localhost:3000/api/webhook/{id}
```

In demo mode, use **Send test request** in the dashboard instead. With a backend attached the same button sends a real request to the endpoint.

## Design system

Visual decisions live in [DESIGN.md](DESIGN.md); product truth lives in
[PRODUCT.md](PRODUCT.md). Design tokens are defined once in
`app/globals.css` and exposed through `tailwind.config.ts` — there is no
second Tailwind config, and adding one will silently shadow the first.

Shared UI lives in `components/moqa/`: `Panel`, `CopyField`, `LiveDot`,
`MethodBadge`, `StatusBadge`, `ThemeToggle`.

## Troubleshooting

**Every page 500s on boot.** A partial `.env.local` — one Supabase variable
set and not the other — puts the app in live mode without working credentials.
Set both, or neither.

**Requests never appear with Supabase attached.** See the service-role note
above; this is the most common cause.

**Realtime updates don't arrive.** Confirm Realtime is enabled for
`webhook_requests` and check the browser console for WebSocket errors.
