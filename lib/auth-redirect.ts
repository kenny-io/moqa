/**
 * Where `/auth/callback` may send a visitor once it has dealt with its code.
 *
 * `next` arrives in a URL that anyone can craft and mail to an owner, so it is
 * never used as a destination. It is only compared, character for character,
 * against the short list below; anything else lands on the dashboard. No
 * parsing, decoding or normalising happens here on purpose: a value that needs
 * any of that to become an allowed path is not an allowed path.
 */

export const DEFAULT_NEXT_PATH = '/dashboard';

/**
 * Set to `invalid` on the set-password page's URL when the link that led there
 * could not be exchanged for a session.
 */
export const INVALID_LINK_PARAM = 'link';

/** The page a password-recovery link lands on. */
export const UPDATE_PASSWORD_PATH = '/auth/update-password';

const ALLOWED_NEXT_PATHS: readonly string[] = [UPDATE_PASSWORD_PATH];

export function resolveNextPath(next: string | null | undefined): string {
  if (typeof next !== 'string') return DEFAULT_NEXT_PATH;
  return ALLOWED_NEXT_PATHS.includes(next) ? next : DEFAULT_NEXT_PATH;
}

/** Where a failed link lands when nobody is signed in. */
export const SIGN_IN_PATH = '/auth/sign-in';

/**
 * Whether a freshly exchanged session came from a password-recovery link.
 *
 * The recovery link returns to the plain callback address, the only one an
 * auth project is certain to accept, so nothing in the URL says what kind of
 * link it was. The session does: its access token lists how the visitor
 * authenticated (`amr`), and a recovery link is recorded as `recovery`.
 *
 * The token is only read, never trusted for access: it was issued to this
 * server by the auth service a moment ago, and the answer decides nothing
 * but which page to show next.
 */
export function isRecoverySession(accessToken: string | null | undefined): boolean {
  if (typeof accessToken !== 'string') return false;
  const payload = accessToken.split('.')[1];
  if (!payload) return false;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const claims: unknown = JSON.parse(atob(padded));
    if (typeof claims !== 'object' || claims === null) return false;
    const amr = (claims as { amr?: unknown }).amr;
    if (!Array.isArray(amr)) return false;
    return amr.some((entry) =>
      typeof entry === 'string'
        ? entry === 'recovery'
        : typeof entry === 'object' &&
          entry !== null &&
          (entry as { method?: unknown }).method === 'recovery'
    );
  } catch {
    return false;
  }
}


/**
 * The same address without the callback's own parameters, or `null` when
 * there is nothing to remove.
 *
 * The hosting platform copies the incoming query string onto a redirect whose
 * `Location` has none, so the callback's `?code=…` follows the visitor to the
 * page they land on. By then the code is spent. It is untidy in the address
 * bar, and the auth client reads `code` from the URL on load: paired with a
 * verifier left over from an abandoned attempt, it would try the spent code
 * again and sign the visitor out. The middleware uses this to redirect such an
 * address to its clean form before any page renders.
 *
 * `next` only ever means something to the callback, so it goes with the code.
 * Every other parameter is kept, in its original order.
 */
export function withoutCallbackParams(pathname: string, search: string): string | null {
  const params = new URLSearchParams(search);
  if (!params.has('code')) return null;
  params.delete('code');
  params.delete('next');
  const rest = params.toString();
  return rest ? `${pathname}?${rest}` : pathname;
}
