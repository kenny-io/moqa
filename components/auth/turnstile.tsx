'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { useTheme } from 'next-themes';

/**
 * Cloudflare Turnstile for the email sign-in and sign-up forms.
 *
 * The browser only collects a token. Verification happens server-side, inside
 * Supabase Auth: the token travels as `options.captchaToken`, and Supabase
 * checks it against the widget secret stored in the project's auth settings.
 * The secret never lives in this repository or its environment.
 *
 * Inert unless `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set, so shipping this code
 * changes nothing until the key exists. Turn the check on in Supabase only
 * AFTER a build that sends tokens is live — a client that sends no token is
 * rejected the moment the check is enabled.
 */

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
export const turnstileConfigured = TURNSTILE_SITE_KEY.length > 0;

const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Cloudflare's activation marker; keep it on every widget this app renders. */
const ACTION = 'turnstile-spin-v2';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: 'light' | 'dark';
      size: 'flexible';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    }
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptLoading: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoading = null;
      reject(new Error('Turnstile failed to load'));
    };
    document.head.appendChild(script);
  });
  return scriptLoading;
}

export interface TurnstileHandle {
  /** Tokens are single-use: ask for a fresh one after any rejected attempt. */
  reset: () => void;
}

interface TurnstileProps {
  /** A token when the check passes; `null` when it expires, errors or resets. */
  onToken: (token: string | null) => void;
  /** The widget could not load or run, so no token will arrive. */
  onUnavailable?: () => void;
}

export const Turnstile = forwardRef<TurnstileHandle, TurnstileProps>(
  function Turnstile({ onToken, onUnavailable }, ref) {
    const container = useRef<HTMLDivElement>(null);
    const widgetId = useRef<string | null>(null);
    const { resolvedTheme } = useTheme();

    // Held in refs so a parent re-render never tears the widget down.
    const tokenRef = useRef(onToken);
    tokenRef.current = onToken;
    const unavailableRef = useRef(onUnavailable);
    unavailableRef.current = onUnavailable;

    useImperativeHandle(ref, () => ({
      reset: () => {
        tokenRef.current(null);
        if (widgetId.current && window.turnstile) {
          window.turnstile.reset(widgetId.current);
        }
      },
    }));

    useEffect(() => {
      if (!turnstileConfigured) return;
      let cancelled = false;

      loadTurnstile()
        .then(() => {
          if (cancelled || !container.current || !window.turnstile) return;
          widgetId.current = window.turnstile.render(container.current, {
            sitekey: TURNSTILE_SITE_KEY,
            action: ACTION,
            theme: resolvedTheme === 'dark' ? 'dark' : 'light',
            size: 'flexible',
            callback: (token) => tokenRef.current(token),
            'expired-callback': () => tokenRef.current(null),
            'error-callback': () => {
              tokenRef.current(null);
              unavailableRef.current?.();
            },
          });
        })
        .catch(() => {
          if (!cancelled) unavailableRef.current?.();
        });

      return () => {
        cancelled = true;
        if (widgetId.current && window.turnstile) {
          window.turnstile.remove(widgetId.current);
        }
        widgetId.current = null;
        tokenRef.current(null);
      };
      // The widget takes its theme at render time, so a theme switch re-renders it.
    }, [resolvedTheme]);

    if (!turnstileConfigured) return null;

    return (
      <div
        ref={container}
        className="cf-turnstile min-h-[65px]"
        data-action={ACTION}
      />
    );
  }
);
