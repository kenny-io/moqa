export const getAuthConfig = () => {
  const origin = typeof window !== 'undefined'
    ? window.location.origin
    : 'https://usemoqa.xyz';

  return {
    redirectTo: `${origin}/auth/callback`,
  };
};

/**
 * Where a password-recovery link returns to: the same callback address as
 * every other auth round trip, with nothing added.
 *
 * An auth project accepts only the return addresses on its allow-list, and
 * matches them exactly: an address with a query string is a different address
 * and is replaced by the project's fallback, which loses the link. The
 * callback recognises a recovery session by its token instead
 * (`isRecoverySession`), so no hint has to travel in the URL.
 */
export const getPasswordResetRedirect = () => getAuthConfig().redirectTo;
