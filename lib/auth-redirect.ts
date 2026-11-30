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
