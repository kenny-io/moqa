'use client';

import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ArrowLeft } from 'lucide-react';
import type { WebhookRequest } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MethodBadge, StatusBadge } from '@/components/moqa/method-badge';
import { CopyButton } from '@/components/moqa/primitives';
import { BodyViewer } from '@/components/inspector/body-viewer';
import { EmptyState } from '@/components/inspector/empty-state';
import { KeyValueTable } from '@/components/inspector/key-value-table';
import {
  byteLength,
  detectBodyLanguage,
  formatBytes,
  headerValue,
  prettyBody,
} from '@/components/inspector/logic';
import { cn } from '@/lib/utils';

type DetailTab = 'headers' | 'body' | 'query';

interface RequestDetailsProps {
  request: WebhookRequest;
  /** The status code this endpoint currently replies with (not per request). */
  responseStatus: number;
  /** Rendered as a "back to the log" control below `xl`. */
  onBack?: () => void;
  backRef?: React.Ref<HTMLButtonElement>;
  className?: string;
}

const TAB_PANEL =
  'mt-0 min-h-0 flex-1 flex-col focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=active]:flex';

function TabCount({ value }: { value: number }) {
  return (
    <span className="mono ml-1.5 text-2xs text-muted-foreground" aria-hidden="true">
      {value}
    </span>
  );
}

export function RequestDetails({
  request,
  responseStatus,
  onBack,
  backRef,
  className,
}: RequestDetailsProps) {
  // The payload is why the developer is here, so the body is the default view.
  // The tab is kept while moving between requests, to compare like with like.
  const [tab, setTab] = useState<DetailTab>('body');

  const headers = useMemo(() => Object.entries(request.headers), [request.headers]);
  const query = useMemo(
    () => Object.entries(request.query_params),
    [request.query_params]
  );

  const language = detectBodyLanguage(
    request.body,
    headerValue(request.headers, 'content-type')
  );
  const body = useMemo(
    () => prettyBody(request.body, language),
    [request.body, language]
  );
  const hasBody = request.body.length > 0;
  const received = new Date(request.timestamp);

  return (
    <section
      aria-label="Request details"
      className={cn('min-h-0 min-w-0 flex-1 flex-col', className)}
    >
      <div className="flex shrink-0 items-center gap-x-3 gap-y-1.5 border-b border-border px-4 py-2.5 sm:px-5">
        {onBack && (
          <Button
            ref={backRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            className="-ml-1.5 shrink-0 max-sm:h-9 max-sm:w-9 xl:hidden [@media(hover:none)]:h-9 [@media(hover:none)]:w-9"
            aria-label="Back to requests"
            onClick={onBack}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
        )}
        <dl className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <dt className="sr-only">Method</dt>
            <dd>
              <MethodBadge method={request.method} />
            </dd>
          </div>
          {/* The endpoint's current setting, not a record of what this request
              was sent: the reply to each request is not stored. */}
          <div
            className="flex items-center gap-1.5"
            title="What this endpoint is set to reply with now. Requests captured before a change may have received something else."
          >
            <dt>Endpoint replies</dt>
            <dd className="flex">
              <StatusBadge status={responseStatus} />
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt>From</dt>
            <dd className="mono text-foreground">{request.source_ip}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="sr-only">Received</dt>
            <dd>
              <time
                dateTime={request.timestamp}
                suppressHydrationWarning
                className="mono text-foreground"
              >
                {format(received, 'd MMM yyyy, HH:mm:ss')}
              </time>
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="sr-only">Body size</dt>
            <dd className="mono text-foreground">
              {formatBytes(byteLength(request.body))}
            </dd>
          </div>
        </dl>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as DetailTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex min-h-[44px] shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-5">
          <TabsList>
            <TabsTrigger value="headers">
              Headers
              <TabCount value={headers.length} />
              <span className="sr-only">, {headers.length} entries</span>
            </TabsTrigger>
            <TabsTrigger value="body">Body</TabsTrigger>
            <TabsTrigger value="query">
              Query
              <TabCount value={query.length} />
              <span className="sr-only">, {query.length} entries</span>
            </TabsTrigger>
          </TabsList>

          {tab === 'headers' && headers.length > 0 && (
            <CopyButton
              value={JSON.stringify(request.headers, null, 2)}
              message="Headers copied as JSON"
              label="Copy as JSON"
            />
          )}
          {tab === 'body' && hasBody && (
            <CopyButton
              value={request.body}
              message="Raw body copied"
              label="Copy raw body"
            />
          )}
          {tab === 'query' && query.length > 0 && (
            <CopyButton
              value={JSON.stringify(request.query_params, null, 2)}
              message="Query copied as JSON"
              label="Copy as JSON"
            />
          )}
        </div>

        <TabsContent value="headers" className={cn(TAB_PANEL, 'overflow-y-auto')}>
          {headers.length > 0 ? (
            <KeyValueTable
              caption="Request headers"
              nameLabel="Header"
              entries={headers}
            />
          ) : (
            <EmptyState title="No headers">
              <p>This request arrived without any headers.</p>
            </EmptyState>
          )}
        </TabsContent>

        <TabsContent value="body" className={TAB_PANEL}>
          {hasBody ? (
            <div className="relative min-h-[280px] flex-1">
              <div className="absolute inset-0">
                <BodyViewer value={body} language={language} resetKey={request.id} />
              </div>
            </div>
          ) : (
            <EmptyState title="This request had no body">
              <p>
                {query.length > 0
                  ? 'Everything it sent is in the URL. Open the Query tab to read it.'
                  : 'It carried headers only. Open the Headers tab to read them.'}
              </p>
            </EmptyState>
          )}
        </TabsContent>

        <TabsContent value="query" className={cn(TAB_PANEL, 'overflow-y-auto')}>
          {query.length > 0 ? (
            <KeyValueTable
              caption="Query parameters"
              nameLabel="Parameter"
              entries={query}
            />
          ) : (
            <EmptyState title="No query parameters">
              <p>
                Nothing followed the <span className="mono text-foreground">?</span> in
                this request&rsquo;s URL.
              </p>
            </EmptyState>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}
