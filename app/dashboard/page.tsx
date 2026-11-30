'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { WebhookEndpoint } from '@/lib/types';
import { useMoqaStore } from '@/lib/store';
import { Header } from '@/components/layout/header';
import { CreateWebhookDialog } from '@/components/create-webhook-dialog';
import { WebhookInspector } from '@/components/webhook-inspector';
import { endpointRowId } from '@/components/webhook-list';
import { EndpointSidebar } from '@/components/dashboard/endpoint-sidebar';
import {
  EndpointsUnavailable,
  NoEndpointSelected,
  NoEndpoints,
} from '@/components/dashboard/empty-states';
import { InspectorSkeleton } from '@/components/dashboard/skeletons';
import { InspectorBoundary } from '@/components/dashboard/inspector-boundary';
import { showsDetailOnNarrow, type Pane } from '@/components/dashboard/logic';
import { cn } from '@/lib/utils';

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function DashboardPage() {
  const router = useRouter();
  const { mode, status, user, endpoints, loadError, reloadEndpoints } = useMoqaStore();

  // Live, the dashboard belongs to a session. The middleware already keeps
  // signed-out visitors away; this covers a session that ends while it is open.
  const signedOut = mode === 'live' && status === 'ready' && user === null;
  useEffect(() => {
    if (signedOut) router.replace('/auth/sign-in');
  }, [signedOut, router]);

  // Nothing to show yet: the session or the endpoint list is still loading, or
  // the page is on its way to sign-in.
  const loading = status === 'loading' || signedOut;

  // `undefined` until the endpoint list is known, then pinned once: the first
  // endpoint opens by default, and after that the selection is the user's.
  // The demo seed is synchronous, so there it is open on first paint.
  const [selection, setSelection] = useState<string | null | undefined>(() =>
    loading || loadError ? undefined : (endpoints[0]?.id ?? null)
  );
  if (selection === undefined && !loading && !loadError) {
    setSelection(endpoints[0]?.id ?? null);
  }
  const selectedId = selection ?? null;
  const [pane, setPane] = useState<Pane>('list');
  const [createOpen, setCreateOpen] = useState(false);

  const mainRef = useRef<HTMLElement>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const createTriggerRef = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<Pane | null>(null);

  // Derived, so the inspector always gets the fresh object after a config
  // save and the selection clears itself when its endpoint is deleted.
  const endpoint = endpoints.find((e) => e.id === selectedId) ?? null;
  const hasEndpoints = endpoints.length > 0;

  // Below `lg` the dashboard is master/detail: one pane at a time.
  const detailOnNarrow = showsDetailOnNarrow({
    endpointCount: endpoints.length,
    hasSelection: endpoint !== null,
    pane,
    loading,
  });

  const openEndpoint = useCallback((target: WebhookEndpoint) => {
    setSelection(target.id);
    setPane('detail');
    pendingFocus.current = 'detail';
  }, []);

  const openCreate = useCallback((event: React.MouseEvent<HTMLElement>) => {
    createTriggerRef.current = event.currentTarget;
    setCreateOpen(true);
  }, []);

  const backToList = useCallback(() => {
    setPane('list');
    pendingFocus.current = 'list';
  }, []);

  const focusMain = useCallback(() => {
    const main = mainRef.current;
    if (!main) return;
    // First control that is actually rendered: the inspector keeps a back
    // button in the DOM that is hidden on wide screens.
    const visible = Array.from(main.querySelectorAll<HTMLElement>(FOCUSABLE)).find(
      (element) => element.getClientRects().length > 0
    );
    (visible ?? main).focus();
  }, []);

  /** After a create whose trigger is gone or hidden: the new row if it is on
   *  screen, otherwise the inspector that replaced the list. */
  const focusAfterCreate = useCallback(() => {
    const row = document.querySelector<HTMLElement>(
      '[data-row-primary][aria-current="true"]'
    );
    if (row && row.getClientRects().length > 0) row.focus();
    else focusMain();
  }, [focusMain]);

  /** For when the control that held focus is gone or hidden. */
  const focusFallback = useCallback(() => {
    const createButton = createButtonRef.current;
    if (createButton && createButton.offsetParent !== null) createButton.focus();
    else focusMain();
  }, [focusMain]);

  // When a pane swap hides the focused control, carry focus across. On wide
  // screens both panes stay visible and focus is left where the user put it.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;

    if (target === 'detail') {
      // List still on screen (wide layout): nothing was hidden.
      const row = selectedId && document.getElementById(endpointRowId(selectedId));
      if (row && row.getClientRects().length > 0) return;
      // Focus is somewhere visible, e.g. inside the closing create dialog,
      // which hands focus on by itself.
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.offsetParent !== null) return;
      focusMain();
    } else if (selectedId) {
      document.getElementById(endpointRowId(selectedId))?.focus();
    }
  }, [pane, selectedId, focusMain]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-surface text-foreground supports-[height:100dvh]:h-[100dvh]">
      <Header variant="app" showAuthButtons={false} showUserMenu />

      <div className="flex min-h-0 flex-1">
        <EndpointSidebar
          ref={createButtonRef}
          endpoints={endpoints}
          selectedId={selectedId}
          onSelect={openEndpoint}
          onCreate={openCreate}
          onEmptied={focusFallback}
          loading={loading}
          unavailable={loadError !== null}
          className={cn(
            'w-full shrink-0 lg:w-[300px]',
            detailOnNarrow ? 'hidden lg:flex' : 'flex'
          )}
        />

        <main
          ref={mainRef}
          tabIndex={-1}
          className={cn(
            'min-h-0 min-w-0 flex-1 flex-col bg-panel -outline-offset-2',
            detailOnNarrow ? 'flex' : 'hidden lg:flex'
          )}
        >
          {loading ? (
            <InspectorSkeleton />
          ) : loadError ? (
            <EndpointsUnavailable message={loadError} onRetry={reloadEndpoints} />
          ) : endpoint ? (
            <InspectorBoundary resetKey={endpoint.id} onBack={backToList}>
              <WebhookInspector endpoint={endpoint} onBack={backToList} />
            </InspectorBoundary>
          ) : hasEndpoints ? (
            <NoEndpointSelected />
          ) : (
            <NoEndpoints onCreate={openCreate} />
          )}
        </main>
      </div>

      <CreateWebhookDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={openEndpoint}
        triggerRef={createTriggerRef}
        onFocusFallback={focusAfterCreate}
      />
    </div>
  );
}
