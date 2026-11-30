import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase-server';
import {
  DEFAULT_NEXT_PATH,
  INVALID_LINK_PARAM,
  resolveNextPath,
} from '@/lib/auth-redirect';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');

  // Demo mode has no auth provider to call back from.
  if (!isSupabaseConfigured) {
    return NextResponse.redirect(new URL('/auth/sign-in', request.url));
  }

  // `next` is honoured only from a fixed allow-list; anything else is the
  // dashboard. See `lib/auth-redirect.ts`.
  const destination = resolveNextPath(requestUrl.searchParams.get('next'));

  // An allow-listed page handles arriving without a session itself: the
  // set-password page shows why the link did not work and how to get another.
  // So it is the destination whatever happened to the code — exchanged, absent
  // (Supabase sends `?error=...` instead for an expired or reused link), or
  // refused because this is not the browser that requested the link.
  const landsWithoutSession = destination !== DEFAULT_NEXT_PATH;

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

      const {
        data: { session },
      } = await supabase.auth.getSession();
      signedIn = Boolean(session);
    } catch (error) {
      // An unreachable auth server must not turn the callback into a 500.
      console.error('Auth callback: code exchange threw:', error);
    }

    if (!signedIn && !landsWithoutSession) {
      return NextResponse.redirect(new URL('/auth/sign-in', request.url));
    }
  }

  const target = new URL(destination, request.url);

  if (landsWithoutSession && !exchanged) {
    // Tell the page the link failed, whoever happens to be signed in.
    target.searchParams.set(INVALID_LINK_PARAM, 'invalid');
    // Supabase reports a dead link in the URL fragment as well, and a redirect
    // without a fragment of its own inherits it. The auth client reads that
    // fragment on load and signs the visitor out; a fragment here replaces it.
    target.hash = 'invalid';
  }

  // The dashboard after a successful sign-in, or the allow-listed page.
  return NextResponse.redirect(target);
}
