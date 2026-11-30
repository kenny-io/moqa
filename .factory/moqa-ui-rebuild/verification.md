# Verification — Moqa UI rebuild

Environment: macOS, Node v22.18.0, Next 13.5.1, Tailwind 3.3.3. Browser
evidence through the in-app browser pane. Working tree on base `330fc79`,
committed as branch `ui-rebuild`.

## Static checks on the release candidate

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | exit 0 |
| Lint | `npx next lint` | no warnings or errors |
| Logic tests | `node --test components/dashboard/__tests__/logic.test.mjs components/inspector/__tests__/logic.test.mjs lib/store/__tests__/logic.test.mjs` | 59 pass, 0 fail |
| Design detector | `impeccable detect --json app components` | 0 findings |
| Build, no env | `NEXT_DIST_DIR=.next-build npx next build` | compiled, 10/10 pages |
| Build, Supabase + Turnstile env | same with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` set | compiled, 10/10 pages |

## Demo mode (no env), independent QA

Two passes by a separate QA agent, at 1440 px and 390 px, light and dark.

- AC1–AC14: pass on `/`, `/docs`, `/auth/*`, `/dashboard` after fixes.
- Old defects confirmed fixed: response body accepts every keystroke; private
  endpoints show a masked token that reveals and copies; an arrival does not
  steal the selection.
- Real clipboard write confirmed by reading the system clipboard.
- Arrival highlight and listening pulse observed with the tab visible.
- Pass 1 raised 8 minor defects, pass 2 one major and 8 minor; all fixed.
  After the pass-2 fixes: landing console height constant at 390 px across all
  senders (measured), queued click lands, radio group Tab target correct,
  demo dashboard re-checked, console clean.

## Live mode against a production-matching backend

A local Supabase (Postgres 15.14, GoTrue, PostgREST, Realtime) loaded with a
structure-only dump of the hosted project's `public` schema: same tables,
columns, indexes, functions, RLS policies, foreign keys, replica identity and
realtime publication, with email confirmation required as on the hosted
project. App run with `NEXT_PUBLIC_SUPABASE_URL` pointing at it. Test accounts
were local only.

| Flow | Result |
|---|---|
| Sign-up | "Check your email" state; confirmation mail delivered to the local inbox |
| Confirmation link → `/auth/callback` → `/dashboard` | signed in, live empty state, no demo notes |
| Tenant isolation | a second tenant's endpoint is never listed in the first user's dashboard |
| Create private endpoint | row inserted, selected, token and curl shown, no Clear control |
| Inbound, no token / wrong token | 401, nothing stored |
| Inbound, right token (POST and PATCH) | 200 with the configured body, 2 rows stored |
| Realtime | both rows appeared in the open dashboard without a reload; counts updated |
| Send test request | landed in ~205 ms with the arrival highlight |
| Invalid JSON body | save blocked with an inline message |
| Save status 201 + new body | stored; the route then replied 201 with that body |
| Delete endpoint | dialog names the 4 captured requests; row and its requests removed; URL then 404 |
| Sign-out | full navigation to sign-in; `/dashboard` gated afterwards |
| Wrong password | inline "Invalid login credentials", form re-enabled |
| Right password | lands on `/dashboard`; visiting `/auth/sign-in` signed in redirects to `/dashboard` |

## Hosted project, read-only

- The live site's bundle and the hosting provider's environment both point at
  the same Supabase project; migration history, schema and policies were read
  through the Supabase CLI without writing anything.
- With the hosted project's public key and no session, the rebuilt app
  redirects `/dashboard` to sign-in, shows no demo notes, and renders the
  Turnstile test widget on the email forms.

## Not verified

- Signed-in flows against the hosted project itself (no session was available;
  the local mirror above stands in).
- GitHub OAuth round trip.
- A Turnstile token being accepted or rejected by Supabase (the check is not
  enabled on the hosted project).
- Real `prefers-reduced-motion` emulation; the inspector error boundary's
  fallback screen; Safari, Firefox, touch devices and screen readers.

## Follow-up, 30 Nov 2026 (after `0a533fb`)

- **Logo.** The header and footer mark is Moqa's own webhook logo again, in the
  orange of `app/icon.png` (`rgb(253, 90, 2)` computed in both places). The
  pulse-line mark drawn during the rebuild is removed.
- **Sign-up for an address that already has an account.** With email
  confirmation on, the auth service answers with a success and a placeholder
  user. The page used to say "Check your email"; it now says the account exists
  and points to sign-in and GitHub. A new address still reaches "Check your email".
- **Sign-in rejections.** Wrong email or password, and an unconfirmed address,
  each get a message that says what to do next.
- Checked in a browser against a local stand-in that replays the auth
  service's responses (the wrong-password body was captured from the real
  service). Not exercised against the real service. 61 logic tests pass;
  typecheck, lint, detector and production build are clean.
