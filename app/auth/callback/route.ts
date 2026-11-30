import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase-server';
import {
  INVALID_LINK_PARAM,
  SIGN_IN_PATH,
  UPDATE_PASSWORD_PATH,
  isRecoverySession,
  resolveNextPath,
} from '@/lib/auth-redirect';

/**
 * Redirects to a path on the address the browser is already on.
 *
 * The hosting platform hands this route a URL on its own internal host, not
 * the one the visitor typed. An absolute redirect built from `request.url`
 * therefore sends a visitor on the custom domain to the platform's default
 * domain, where the session cookie that was just set does not exist, and the
 * sign-in appears to have failed. A relative `Location` names no host, so the
 * browser stays where it is.
 */
function redirectTo(target: URL) {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: `${target.pathname}${target.search}${target.hash}` },
  });
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');

  // Demo mode has no auth provider to call back from.
  if (!isSupabaseConfigured) {
    return redirectTo(new URL(SIGN_IN_PATH, request.url));
  }

  // The auth service reports a link it would not honour (expired, already
  // used) with `error` parameters instead of a code.
  const reportedDead =
    requestUrl.searchParams.has('error') || requestUrl.searchParams.has('error_code');

  // `next` is honoured only from a fixed allow-list; anything else is the
  // dashboard. See `lib/auth-redirect.ts`. The app's own links do not send it.
  let destination = resolveNextPath(requestUrl.searchParams.get('next'));

  // Whether THIS link produced a session. A session that was already in the
  // browser does not count: a dead link must not pass as a live one just
  // because someone is signed in.
  let exchanged = false;
  let signedIn = false;

  if (code) {
    try {
      const cookieStore = cookies();
      const supabase = createRouteHandlerClient({ cookies: () => cookieStore });

      // A refused code is reported in the result, not thrown.
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) console.error('Auth callback: code exchange failed:', error.message);
      exchanged = !error && Boolean(data?.session);

      // A recovery link's whole purpose is the set-password page.
      if (exchanged && isRecoverySession(data.session?.access_token)) {
        destination = UPDATE_PASSWORD_PATH;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      signedIn = Boolean(session);
    } catch (error) {
      // An unreachable auth server must not turn the callback into a 500.
      console.error('Auth callback: code exchange threw:', error);
    }
  }

  const failed = reportedDead || (Boolean(code) && !exchanged);
  let target = new URL(destination, request.url);

  if (failed) {
    if (destination === UPDATE_PASSWORD_PATH) {
      // That page explains a dead link itself, signed in or not.
      target.searchParams.set(INVALID_LINK_PARAM, 'invalid');
    } else if (!signedIn) {
      // Nobody is signed in and the link did not change that: say so on the
      // sign-in page instead of showing it with no explanation.
      target = new URL(SIGN_IN_PATH, request.url);
      target.searchParams.set(INVALID_LINK_PARAM, 'invalid');
    }
    // The auth service repeats its error in the URL fragment, and a redirect
    // without a fragment of its own inherits it. The auth client reads that
    // fragment on load and signs the visitor out; a fragment here replaces it.
    target.hash = 'invalid';
  } else if (code && !signedIn) {
    target = new URL(SIGN_IN_PATH, request.url);
  }

  return redirectTo(target);
}
