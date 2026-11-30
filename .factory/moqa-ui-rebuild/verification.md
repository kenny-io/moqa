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

## Password reset and set-password (MOQA-P), 30 Nov 2026

Environment: dev server in live mode against a local Supabase stack (real auth
service, Postgres with production's structure-only schema and policies, mail
catcher), email confirmation on. Demo checks on the demo dev server.

| AC | Result | How |
|---|---|---|
| AC17 | pass | QA, browser: link present, keyboard-reachable |
| AC18 | pass after fix | QA, browser: existing and unknown addresses give the same panel, including on a rate-limited repeat |
| AC19 | pass | QA, browser: emailed link opened in the requesting browser lands on the form with a session |
| AC20 | pass | QA, browser + database: password set, signed in, sign-out, sign-in with the new password |
| AC21 | pass after fix | QA, browser: used link, foreign-browser link and typed URL show the invalid state, signed out and signed in; a session already in the browser survives |
| AC22 | pass | QA, browser: account menu path sets and changes a password |
| AC23 | pass | QA, about 80 crafted requests; 8 unit tests |
| AC24 | code-read only | No site key on the test server |
| AC25 | pass | QA, browser, demo server |
| AC26 | pass | QA: 390px, dark, focus, alerts; dark error text 5.64:1 after a token fix |

Defects found and fixed: rate-limit error revealed which addresses have an
account; a dead link opened while signed in signed the visitor out or showed
another account's form; demo mode claimed a change; raw "User already
registered" on sign-up; dark error text at 3.8:1; a dead-end button and lost
focus in the signed-in invalid-link panel (last two re-checked by the PM in a
browser, not by QA).

Final checks on the committed tree: typecheck and lint clean, 71 tests pass,
detector 0 findings, production build passes with and without Supabase
variables.

Not verified: anything on the production project (mail delivery of a recovery
link, its cooldown and "secure password change" setting, whether its redirect
settings accept this origin); an account with a GitHub identity only (the
stand-in was an admin-created account); Turnstile on the reset form in a
browser; a link expired by time; a network failure on the reset form. The
page hides rate limits; the auth service's own responses are outside this
change.

## Pre-merge check: will merging break the live app? (30 Nov 2026, commit `3178be3`)

Question from the owner after seeing demo wording on the local demo copy.
The demo copy is the build with no Supabase variables; the hosted build has
them.

| Check | Result |
|---|---|
| Hosting variables | The Supabase URL and key are set for every deploy context, so the deploy preview is the production build on another address |
| Deploy preview of `3178be3`, HTTP | All pages 200; `/dashboard` redirects to sign-in; callback and `next` behave as locally; webhook route answers 404 for an unknown id on GET, POST, PUT, PATCH, DELETE |
| Deploy preview, browser, signed out | Live mode: no demo wording, no bot-check widget, logo and reset link present, console clean |
| Routes | Every route on the live site still exists; two auth pages added |
| Inbound webhook route | Same code path as the live site apart from PATCH and the lazy client; same key, same queries, same reply |
| Dependencies | `package.json` and the lockfile are unchanged from the live commit |
| Production data shapes (aggregates only, read-only) | 11 endpoints, 31 requests. All URLs relative; all replies 200 / JSON / no delay; 3 endpoints have no `headers` key in their reply config, which the mapper fills. No orphans, no null owners |
| Production access rules (read-only, per account) | For each of the 8 accounts, the new dashboard's queries return exactly the endpoints and requests that account owns |
| Signed-in app as a production build (`next start`) against a local stack with production's schema and policies | Independent QA, 11 areas, all pass: sign-up and confirmation, endpoints, inbound requests with realtime, reply config, rows shaped like production's, delete with cascade, sessions, tenant isolation, password flows, messages, console and server health. No demo wording anywhere in live mode |

Minor items found, none a regression against the live site: no message when
an already-used confirmation link lands on sign-in; the marketing header
still offers "Sign in" to a signed-in visitor; a request's detail shows the
endpoint's current reply rather than the one it received; header order
differs after reload; another endpoint's sidebar count updates only on
selection or reload; a JSON content type with an invalid body returns 500
(same on the live site, documented).

Not observed: a signed-in session on the hosted build itself (GitHub or email
sign-in on the live domain, hosted realtime, real mail). The sign-in call,
callback exchange and middleware session read are the same library calls the
live site makes today. Rollback: re-publish the current production deploy in
the hosting dashboard.

## Reset link against production's return-address rules (30 Nov 2026)

Found by the owner's sign-in attempt on the deploy preview, which the auth
service sent to its fallback address. The auth service records the return
address it keeps for each sign-in attempt; read-only, those records show it
matches addresses exactly. It keeps the plain callback on the live domain and
on `localhost:3000`, and replaces everything else with its fallback,
including the callback with a `next` query string that the reset link used.
The reset flow would not have worked once live.

Fix: the reset link returns to the plain callback; the callback recognises a
recovery session from its token. A failed link with nobody signed in lands on
sign-in with a note.

Verified by the PM (not independent QA) in a browser against a local auth
service configured the same way (fallback on another host, allow-list with
the plain callback only):

| Case | Result |
|---|---|
| Old address (`…/callback?next=…`) | replaced by the fallback, as on production |
| Reset request from the app | link returns to the plain callback |
| Link opened in the requesting browser | set-password page, correct account, password saved, dashboard |
| Used link, signed in | dashboard, session kept |
| Used link, signed out | sign-in page with the note |
| Sign-up confirmation link | dashboard, not the set-password page |

75 tests pass (4 new for the token reader); typecheck, lint, detector and both
builds clean. Still not observed: this flow on the hosted project itself.

## Callback redirect host on the hosting platform (30 Nov 2026, commit `d57aa8d`)

Found while checking the deploy preview of the reset fix. The hosting platform
gives the callback route a URL on its internal host. The live site's callback
therefore answers a request on the custom domain with an absolute redirect to
the platform's default domain (observed with a plain GET on the live site),
where the session cookie just set does not exist. The branch had the same
line.

Fix: the callback answers with a relative `Location`.

| Check | Result |
|---|---|
| Local production build, raw header | `location: /dashboard`, also with spoofed `Host` and `X-Forwarded-Host` |
| Deploy preview of `d57aa8d`, raw header | relative `Location`; a browser stays on the preview address (it moved to the deploy's internal address before) |
| Real code exchange through the changed callback (local auth stack, sign-up confirmation link) | session cookie set, dashboard signed in, survives reload |
| Middleware redirects | unaffected: they already used the visitor's address, on the live site and the preview |

75 tests, typecheck and lint clean. Not observed: the callback on the custom
domain itself, which only exists after merge.


## Signed-in session against the production backend (30 Nov 2026, commit `46b126d`)

A production build of the branch (`next start`, port 3000) pointed at the
production auth and database, with the owner signing in through GitHub in a
real browser. Read-only: nothing was created, changed or deleted.

| Check | Result |
|---|---|
| GitHub round trip | the auth service kept this copy's callback as the return address; the browser came back to `/dashboard`, no code or error left in the URL |
| Session | auth cookie set; survives reload; `/auth/sign-in` redirects a signed-in visitor to `/dashboard`; marketing page still opens |
| Endpoint list | 1 endpoint shown; the database holds 1 for this account |
| Requests | 2 shown with method, content type, sender and time; they match the 2 stored rows (times, body size 1.7 kB, 33 headers) |
| Reply settings | status, content type, delay and body load from the stored row |
| Demo wording | none; no console errors |

| Live arrival (owner approved one test request) | one labelled POST sent from outside the browser through the branch's intake route: answered 200 with the configured body in 0.7 s, appeared in the open dashboard without a reload (count 2 to 3), stored once |

Not observed: creating or deleting an endpoint on the hosted project, and
email flows there. The custom domain serves this code only after merge.

## Release (30 Nov 2026)

Pull request #8 merged into `main` as `5f74531` with the owner's approval.
The hosting platform's production deploy `6b0d8ad4a3d8bd0092cf39f2` went
ready from that commit. Rollback: republish deploy `6994b0ddcd0b7e0008aff4c3`
(commit `330fc79`).

Checked on the custom domain after the deploy:

| Check | Result |
|---|---|
| Pages (`/`, `/docs`, sign-in, sign-up, forgot-password, update-password, icon) | 200 |
| `/dashboard` signed out | 307 to `/auth/sign-in`, relative |
| Callback: no code, dead code, code on the site root | relative `Location` each time; dead code lands on sign-in with the notice |
| Unknown webhook id, all methods | 404 |
| Demo wording | none |
| GitHub sign-in in a real browser | returned to `/dashboard` on the custom domain, signed in, owner's endpoint and 3 requests shown, "Listening", no console errors |
| Session | survives reload; `/auth/sign-in` redirects to `/dashboard` |
| Data | endpoint, request and account totals unchanged by the release |

Defect found, cosmetic: after sign-in the address bar reads
`/dashboard?code=…`. The hosting platform copies the incoming query string
onto a redirect whose `Location` has none. The code is already spent and the
page works, including on reload. Not fixed in this release.

Not observed on the hosted project: creating or deleting an endpoint, a
request arriving through the custom domain, and the email flows.

## Spent sign-in code left in the address (30 Nov 2026, commit `c229a0f`, pull request #9)

The middleware redirects any address carrying a `code`, other than the site
root and the callback, to the same address without it. Inbound webhook
requests return before the check.

| Check | Result |
|---|---|
| Tests, typecheck, lint, production build | 79 tests pass (4 new); clean |
| Local production build, raw responses | `/dashboard?code=abc` to `/dashboard`; other parameters kept; root with a code still goes to the callback; dead code still lands on sign-in with its notice; webhook GET and POST with `?code=` not redirected |
| Deploy preview, raw responses | same results; the host does not copy the query back onto the middleware's redirect, so there is no loop (2 hops to sign-in when signed out) |

Not observed: a real sign-in ending on a clean address. The preview cannot
complete a sign-in, so that is only visible on the custom domain after merge.
