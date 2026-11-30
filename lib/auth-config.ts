import { UPDATE_PASSWORD_PATH } from '@/lib/auth-redirect';

export const getAuthConfig = () => {
  const origin = typeof window !== 'undefined'
    ? window.location.origin
    : 'https://usemoqa.xyz';

  return {
    redirectTo: `${origin}/auth/callback`,
  };
};

/**
 * Where a password-recovery link returns to: the same callback as every other
 * auth round trip, asked to hand over to the set-password page afterwards.
 * The callback honours `next` only from its allow-list.
 */
export const getPasswordResetRedirect = () => {
  const url = new URL(getAuthConfig().redirectTo);
  url.searchParams.set('next', UPDATE_PASSWORD_PATH);
  return url.toString();
};
