import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { UPDATE_PASSWORD_PATH, withoutCallbackParams } from '@/lib/auth-redirect';

const WEBHOOK_PATH = /^\/api\/webhook\/.+/;

/** Reachable without a session: marketing, docs, and every auth screen. */
function isPublicPath(pathname: string) {
  return pathname === '/' || pathname === '/docs' || pathname.startsWith('/auth/');
}

/**
 * Supabase is configured only when both env vars are present. Without them the
 * app runs on the in-memory demo store, which owns its own session, so nothing
 * is gated and Supabase is never imported.
 */
const supabaseConfigured =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export async function middleware(req: NextRequest) {
  if (!supabaseConfigured) {
    return NextResponse.next();
  }

  const { pathname, searchParams } = req.nextUrl;

  // Inbound webhooks are public and carry no session: pass them straight
  // through, before any auth client is built.
  if (WEBHOOK_PATH.test(pathname)) {
    return NextResponse.next();
  }

  // Supabase can land an OAuth or email-confirmation code on the site root.
  const callbackCode = searchParams.get('code');
  if (callbackCode && pathname === '/') {
    const callback = new URL('/auth/callback', req.url);
    callback.searchParams.set('code', callbackCode);
    return NextResponse.redirect(callback);
  }

  // The callback exchanges its code for a session itself.
  if (pathname === '/auth/callback') {
    return NextResponse.next();
  }

  // Anywhere else a `code` is one the callback has already spent, carried
  // over by the host. Send the visitor to the same address without it. See
  // `withoutCallbackParams`.
  if (req.method === 'GET' || req.method === 'HEAD') {
    const clean = withoutCallbackParams(pathname, req.nextUrl.search);
    if (clean) {
      return NextResponse.redirect(new URL(clean, req.url));
    }
  }

  const res = NextResponse.next();
  const { createMiddlewareClient } = await import('@supabase/auth-helpers-nextjs');
  const supabase = createMiddlewareClient({ req, res });

  // Also refreshes an expired session, writing the new cookies onto `res`.
  const {
    data: { session },
  } = await supabase.auth.getSession();

  // Someone already signed in has no use for the sign-in screens. The
  // set-password page is the exception: a recovery link arrives there with a
  // fresh session, and the account menu links to it. Without a session it
  // explains itself, so it is never gated either.
  if (session && pathname.startsWith('/auth/') && pathname !== UPDATE_PASSWORD_PATH) {
    return NextResponse.redirect(new URL('/dashboard', req.url));
  }

  if (!session && !isPublicPath(pathname)) {
    return NextResponse.redirect(new URL('/auth/sign-in', req.url));
  }

  return res;
}

export const config = {
  // Image files (the app icon among them) are public and never need a session.
  // Without this a signed-out visitor's request for /icon.png is redirected to
  // the sign-in page.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)',
  ],
};
