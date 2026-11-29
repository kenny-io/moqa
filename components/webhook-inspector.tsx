'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Link2,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCw,
  Send,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { WebhookEndpoint } from '@/lib/types';
import { useLiveRequests, useMoqaStore } from '@/lib/store';
import { usePendingAction } from '@/lib/use-pending-action';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CopyButton, CopyField, LiveLabel } from '@/components/moqa/primitives';
import { RequestList, requestRowId } from '@/components/request-list';
import { RequestDetails } from '@/components/request-details';
import { ResponseConfig } from '@/components/response-config';
import { EmptyState } from '@/components/inspector/empty-state';
import { RequestListSkeleton } from '@/components/inspector/request-list-skeleton';
import { buildCurl, maskToken, resolveSelection } from '@/components/inspector/logic';
import { useOrigin } from '@/components/inspector/use-origin';
import { cn } from '@/lib/utils';

interface WebhookInspectorProps {
  /** Always the fresh object from the store. */
  endpoint: WebhookEndpoint;
  /** Renders a back control below `lg` when provided. */
  onBack?: () => void;
}

type PaneTab = 'requests' | 'response';

const TAB_PANEL =
  'mt-0 min-h-0 flex-1 focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=active]:flex data-[state=inactive]:hidden';

/** Icon buttons grow to a comfortable tap size on small and touch screens. */
const TOUCH_TARGET =
  'max-sm:h-9 max-sm:w-9 [@media(hover:none)]:h-9 [@media(hover:none)]:w-9';
/** The same, for the reveal and copy buttons inside a `CopyField`. */
const TOUCH_FIELD =
  'max-sm:[&_button]:h-9 max-sm:[&_button]:w-9 [@media(hover:none)]:[&_button]:h-9 [@media(hover:none)]:[&_button]:w-9';

/**
 * Everything inside the main pane for one endpoint. The pane is keyed by the
 * endpoint id, so selection, the open tab and any unsaved response edits reset
 * when a different endpoint is chosen — and nothing mirrors `endpoint` into
 * state, so a saved config is never shown stale.
 */
export function WebhookInspector({ endpoint, onBack }: WebhookInspectorProps) {
  return <InspectorPane key={endpoint.id} endpoint={endpoint} onBack={onBack} />;
}

function HeaderField({
  icon: Icon,
  label,
  className,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex min-w-0 items-center gap-2', className)}
    >
      <span className="flex w-[4.25rem] shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {label}
      </span>
      {children}
    </div>
  );
}

function InspectorPane({ endpoint, onBack }: WebhookInspectorProps) {
  const {
    mode,
    requestsFor,
    requestsStatusFor,
    requestCountFor,
    reloadRequests,
    sendTestRequest,
    canClearRequests,
    clearRequests,
    freshRequestIds,
    isLive,
    setLive,
  } = useMoqaStore();
  const requests = requestsFor(endpoint.id);
  const status = requestsStatusFor(endpoint.id);
  // Until the first page answers, an empty log means "not known", not "none".
  const loading = status === 'loading' && requests.length === 0;
  const failed = status === 'error' && requests.length === 0;
  // The total can exceed what is listed: live holds the newest page only.
  const total = requestCountFor(endpoint.id) ?? (status === 'ready' ? requests.length : null);

  const [tab, setTab] = useState<PaneTab>('requests');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Below `xl` the log and the detail share one column; this is which is shown.
  const [detailOpen, setDetailOpen] = useState(false);
  const [responseDirty, setResponseDirty] = useState(false);

  const { pending: sending, run: runSend } = usePendingAction();

  // Keeps this endpoint's log live: the simulated stream in demo, a realtime
  // channel otherwise. No arrival callback is needed: selection is derived
  // from current state on every render, so nothing can read a stale "selected
  // request" the way the old realtime subscription did.
  useLiveRequests(endpoint.id);

  // A selection that still exists is kept (arrivals never steal it). With
  // nothing selected, the newest request is pinned and then stays put.
  const pinnedId = resolveSelection(selectedId, requests);
  if (pinnedId !== selectedId) setSelectedId(pinnedId);
  const selected = requests.find((r) => r.id === pinnedId) ?? null;
  const showDetail = detailOpen && selected !== null;

  const origin = useOrigin();
  const url = `${origin}/api/webhook/${endpoint.id}`;
  const token = endpoint.is_private ? endpoint.auth_token : undefined;
  const curl = buildCurl({ url, token });
  const curlMasked = buildCurl({ url, token: token ? maskToken(token) : undefined });

  // Moving between the log and the detail on small screens swaps what is on
  // screen, so focus follows it.
  const backRef = useRef<HTMLButtonElement>(null);
  const emptySendRef = useRef<HTMLButtonElement>(null);
  const focusAfterSwap = useRef<'detail' | 'list' | 'empty' | null>(null);
  useEffect(() => {
    const target = focusAfterSwap.current;
    focusAfterSwap.current = null;
    if (target === 'detail') {
      // Only visible (and only needed) below `xl`.
      if (backRef.current?.offsetParent) backRef.current.focus();
    } else if (target === 'list' && pinnedId) {
      document.getElementById(requestRowId(pinnedId))?.focus();
    } else if (target === 'empty') {
      // Clear removes its own button; hand focus to the next useful control.
      emptySendRef.current?.focus();
    }
  }, [detailOpen, pinnedId]);

  const handleSelect = (requestId: string) => {
    setSelectedId(requestId);
    if (!detailOpen) focusAfterSwap.current = 'detail';
    setDetailOpen(true);
  };

  const handleBackToList = () => {
    focusAfterSwap.current = 'list';
    setDetailOpen(false);
  };

  const handleClear = () => {
    const count = requests.length;
    clearRequests(endpoint.id);
    focusAfterSwap.current = 'empty';
    setDetailOpen(false);
    toast.success(count === 1 ? 'Cleared 1 request' : `Cleared ${count} requests`);
  };

  const handleSendTest = async () => {
    const result = await runSend(() => sendTestRequest(endpoint.id));
    if (result?.error) {
      toast.error('Test request failed', { description: result.error });
    }
  };

  // Stays focusable while pending: a disabled button would drop keyboard focus.
  const sendIcon = sending ? (
    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
  ) : (
    <Send className="h-4 w-4" aria-hidden="true" />
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-1 basis-48 items-center gap-1.5">
            {onBack && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={cn('-ml-1.5 shrink-0 lg:hidden', TOUCH_TARGET)}
                aria-label="Back to endpoints"
                onClick={onBack}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <h1 className="min-w-0 truncate text-lg font-semibold text-foreground">
              {endpoint.name}
            </h1>
          </div>

          <div className="flex items-center gap-1">
            <span role="status">
              <LiveLabel live={isLive} />
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={isLive ? 'Pause live requests' : 'Resume live requests'}
              title={isLive ? 'Pause live requests' : 'Resume live requests'}
              className={TOUCH_TARGET}
              onClick={() => setLive(!isLive)}
            >
              {isLive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-busy={sending || undefined}
            onClick={handleSendTest}
          >
            {sendIcon}
            Send test request
          </Button>
        </div>

        <div
          className={cn(
            'mt-3 grid gap-2',
            token && 'xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-x-5'
          )}
        >
          <HeaderField icon={Link2} label="URL" className={cn(!token && 'max-w-3xl')}>
            <CopyField
              value={url}
              copyLabel="Copy endpoint URL"
              className={cn('min-w-0 flex-1', TOUCH_FIELD)}
            />
          </HeaderField>

          {token && (
            <>
              <HeaderField icon={Lock} label="Token">
                <CopyField
                  value={token}
                  secret
                  copyLabel="Copy token"
                  className={cn('min-w-0 flex-1', TOUCH_FIELD)}
                />
              </HeaderField>
              {/* Demo mode records nothing from outside, so it offers no curl. */}
              {mode !== 'demo' && (
                <HeaderField icon={Terminal} label="curl" className="xl:col-span-2">
                  <CopyField
                    value={curl}
                    copyLabel="Copy curl command"
                    display={buildCurl({
                      url,
                      token: maskToken(token),
                      multiline: false,
                    })}
                    className={cn('min-w-0 flex-1', TOUCH_FIELD)}
                  />
                </HeaderField>
              )}
            </>
          )}
        </div>
      </header>

      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as PaneTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex min-h-[48px] shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-5">
          <TabsList>
            <TabsTrigger value="requests">
              Requests
              {total !== null && (
                <>
                  <span
                    className="mono ml-1.5 text-2xs text-muted-foreground"
                    aria-hidden="true"
                  >
                    {total}
                  </span>
                  <span className="sr-only">, {total} captured</span>
                </>
              )}
            </TabsTrigger>
            <TabsTrigger value="response">
              Response
              {responseDirty && (
                <>
                  <span
                    aria-hidden="true"
                    className="ml-1.5 h-1.5 w-1.5 rounded-full bg-muted-foreground"
                  />
                  <span className="sr-only">, unsaved changes</span>
                </>
              )}
            </TabsTrigger>
          </TabsList>

          {canClearRequests && tab === 'requests' && requests.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-mr-2"
              onClick={handleClear}
            >
              <Trash2 className="h-4 w-4" />
              Clear
            </Button>
          )}
        </div>

        <TabsContent value="requests" className={TAB_PANEL}>
          {loading ? (
            <div className="min-h-0 w-full overflow-hidden xl:w-[340px] xl:shrink-0 xl:border-r xl:border-border">
              <RequestListSkeleton />
            </div>
          ) : failed ? (
            <EmptyState title="Requests could not be loaded" className="overflow-y-auto">
              <p>
                The endpoint itself is unaffected and keeps capturing traffic. Check
                your connection and try again.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => reloadRequests(endpoint.id)}
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </Button>
            </EmptyState>
          ) : requests.length === 0 ? (
            <EmptyState title="No requests yet" className="overflow-y-auto">
              {mode === 'demo' ? (
                // No datastore is attached in demo mode: a real call to this URL
                // answers 503 and is not recorded, so do not send anyone to curl.
                <p>
                  This build runs on demo data, so calls to this URL from outside
                  are not recorded. Send a test request to see one land here.
                </p>
              ) : (
                <>
                  <p>
                    Point a service at this endpoint, or call it yourself. Each
                    request shows up here the moment it lands.
                  </p>
                  <div className="w-fit max-w-full rounded-lg border border-border bg-inset">
                    <div className="flex items-center justify-between gap-2 border-b border-border py-1 pl-3 pr-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        Try it from a terminal
                      </span>
                      <CopyButton value={curl} message="curl command copied" label="Copy" />
                    </div>
                    <pre className="mono overflow-x-auto px-3 py-2.5 text-xs leading-5 text-foreground">
                      {curlMasked}
                    </pre>
                  </div>
                  {token && (
                    <p className="text-xs">
                      The token is hidden here. Copy pastes the full command, token
                      included.
                    </p>
                  )}
                </>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  ref={emptySendRef}
                  type="button"
                  size="sm"
                  aria-busy={sending || undefined}
                  onClick={handleSendTest}
                >
                  {sendIcon}
                  Send test request
                </Button>
                <span className="text-xs">
                  {mode === 'demo'
                    ? 'Fires a sample event at this endpoint.'
                    : 'Posts a small JSON event to this endpoint.'}
                </span>
              </div>
            </EmptyState>
          ) : (
            <>
              <div
                className={cn(
                  'min-h-0 w-full overflow-y-auto xl:block xl:w-[340px] xl:shrink-0 xl:border-r xl:border-border',
                  showDetail ? 'hidden' : 'block'
                )}
              >
                <RequestList
                  requests={requests}
                  selectedId={pinnedId}
                  freshIds={freshRequestIds}
                  onSelect={handleSelect}
                />
                {total !== null && total > requests.length && (
                  <p className="tnum border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
                    Showing the newest {requests.length} of {total} requests.
                  </p>
                )}
              </div>

              {selected ? (
                <RequestDetails
                  request={selected}
                  responseStatus={endpoint.response_config.status_code}
                  onBack={handleBackToList}
                  backRef={backRef}
                  className={cn('xl:flex', showDetail ? 'flex' : 'hidden')}
                />
              ) : (
                <EmptyState title="No request selected" className="hidden xl:flex">
                  <p>Pick a request from the list to read its headers, body and query.</p>
                </EmptyState>
              )}
            </>
          )}
        </TabsContent>

        {/* Kept mounted so unsaved edits survive a look at the Requests tab. */}
        <TabsContent value="response" forceMount className={TAB_PANEL}>
          <ResponseConfig endpoint={endpoint} onDirtyChange={setResponseDirty} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
