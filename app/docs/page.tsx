import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { CodeBlock } from '@/components/marketing/code-block';
import { isSupabaseConfigured } from '@/lib/supabase-server';
import {
  DISPLAY_ORIGIN,
  endpointUrl,
} from '@/components/marketing/demo-artifacts';
import { DEMO_ENDPOINTS } from '@/lib/demo/data';

/**
 * Read mode. Everything stated here was read off the implementation —
 * `app/api/webhook/[id]/route.ts` for behaviour and `lib/types.ts` for the
 * shape of a response configuration — so the docs cannot drift from the route.
 */

const publicEndpoint = DEMO_ENDPOINTS[0];
const privateEndpoint = DEMO_ENDPOINTS[1];
const retryEndpoint = DEMO_ENDPOINTS[2];

const SECTIONS = [
  { id: 'getting-started', title: 'Getting started' },
  { id: 'creating-an-endpoint', title: 'Creating an endpoint' },
  { id: 'receiving-requests', title: 'Receiving requests' },
  { id: 'inspecting-a-request', title: 'Inspecting a request' },
  { id: 'configuring-the-response', title: 'Configuring the response' },
  { id: 'private-endpoints', title: 'Private endpoints' },
  { id: 'troubleshooting', title: 'Troubleshooting' },
];

const POST_EXAMPLE = `curl -X POST '${endpointUrl(publicEndpoint.id)}' \\
  -H 'Content-Type: application/json' \\
  -d '{"type":"payment_intent.succeeded","amount":4800}'`;

const GET_EXAMPLE = `curl '${endpointUrl(publicEndpoint.id)}?ping=true&source=healthcheck'`;

const PRIVATE_EXAMPLE = `curl -X POST '${endpointUrl(privateEndpoint.id)}' \\
  -H 'Authorization: Bearer ${privateEndpoint.auth_token}' \\
  -H 'Content-Type: application/json' \\
  -d '{"ref":"refs/heads/main"}'`;

const RESPONSE_EXAMPLE = `curl -i -X POST '${endpointUrl(retryEndpoint.id)}'

HTTP/1.1 ${retryEndpoint.response_config.status_code} Service Unavailable
Content-Type: ${retryEndpoint.response_config.content_type}
Retry-After: ${retryEndpoint.response_config.headers['Retry-After']}

${retryEndpoint.response_config.body}`;

const CAPTURED_FIELDS: [string, string][] = [
  ['method', 'The verb as it arrived: GET, POST, PUT, PATCH or DELETE. A HEAD is served by the GET handler.'],
  ['headers', 'Every request header, lower-cased by the runtime.'],
  ['query_params', 'The URL search string, parsed into key/value pairs.'],
  ['body', 'The raw body. JSON is re-serialised; anything else is kept verbatim.'],
  ['source_ip', 'Taken from x-forwarded-for, or the literal string unknown.'],
  ['timestamp', 'Server time, ISO 8601, recorded when the request was stored.'],
];

const CONFIG_FIELDS: [string, string, string][] = [
  [
    'status_code',
    'number',
    'The status Moqa answers with. Must be 200–599. 204, 205 and 304 are not accepted, because they cannot carry a body and Moqa always sends one.',
  ],
  [
    'content_type',
    "'application/json' | 'text/plain' | 'application/xml'",
    'Sets the Content-Type of the reply.',
  ],
  ['body', 'string', 'Sent back byte for byte. Validated when you save, never as you type.'],
  [
    'headers',
    'Record<string, string>',
    'Extra response headers, applied after Content-Type. Stored with the endpoint; the dashboard does not edit them yet.',
  ],
  ['delay', 'number', 'Seconds to wait before replying. The request is stored first.'],
];

export const metadata = { title: 'Docs' };

const ALL_TROUBLE: { code?: string; symptom: string; cause: string; demoOnly?: boolean }[] = [
  {
    code: '503 demo_mode',
    demoOnly: true,
    symptom: 'on every request',
    cause:
      'This build has no datastore attached, so the inbound route records nothing and says so instead of pretending. Use "Send test request" in the dashboard, or set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
  },
  {
    code: '401',
    symptom: 'Unauthorized',
    cause:
      'The endpoint is private and the Authorization header was missing or did not match. The check is an exact string comparison against "Bearer <token>", so a lower-cased scheme or a stray space fails.',
  },
  {
    symptom: 'Nothing appears in the inspector',
    cause:
      'An unauthorized request to a private endpoint is rejected before it is stored, so it never shows up. Check the sender actually set the header — a 401 in its delivery log confirms it reached Moqa.',
  },
  {
    code: '404',
    symptom: 'Webhook not found',
    cause: 'The endpoint id in the URL does not exist, or the endpoint was deleted.',
  },
  {
    code: '500',
    symptom: 'on a request that declared JSON',
    cause:
      'The request set Content-Type: application/json but the body is not valid JSON. Parsing throws before the request is stored. Send it as text/plain to capture it as-is.',
  },
  {
    code: '500',
    symptom: 'on a response status of 204, 205 or 304',
    cause:
      'Moqa always sends the configured body, and the runtime refuses a body on those codes, as it does anything outside 200–599. The dashboard no longer accepts them; an endpoint saved with one earlier keeps failing until its status is changed. Reply with 200 and an empty body instead.',
  },
  {
    symptom: 'The reply takes seconds to arrive',
    cause:
      'A delay is configured on the endpoint. The request is already in the inspector; only the response is held back.',
  },
  {
    symptom: 'The reply has the wrong Content-Type',
    cause:
      'A Content-Type entry in the configured response headers is applied after the content type field, so it wins. Remove it to let content_type decide.',
  },
];

const TROUBLE = ALL_TROUBLE.filter((row) => !row.demoOnly || !isSupabaseConfigured);

export default function DocsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <Header />

      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
            {/* Table of contents — above the content on mobile, beside it on lg */}
            <nav aria-label="On this page" className="mb-10 lg:mb-0">
              <div className="lg:sticky lg:top-20">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
                  On this page
                </h2>
                <ul className="mt-3 border-l border-border">
                  {SECTIONS.map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="-ml-px block border-l border-transparent py-1.5 pl-3 text-sm text-muted-foreground no-underline transition-colors duration-150 ease-instrument hover:border-border-strong hover:text-foreground"
                      >
                        {section.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </nav>

            <div className="min-w-0 max-w-prose">
              <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
                Documentation
              </h1>
              <p className="mt-4 text-base text-muted-foreground">
                How to create an endpoint, what Moqa records when a request
                lands, and how to make it answer the way your test needs.
              </p>

              {/* ---------------------------------------------------------- */}
              <Section id="getting-started" title="Getting started">
                <p>
                  Moqa hands you an HTTP endpoint, records everything sent to it,
                  and answers with a response you define. There are two objects
                  to know: an <Term>endpoint</Term> is the URL, and a{' '}
                  <Term>request</Term> is one captured call to it.
                </p>
                <ol className="mt-4 list-decimal space-y-1.5 pl-5">
                  <li>Create an endpoint from the dashboard.</li>
                  <li>Copy its URL.</li>
                  <li>Point a provider — or curl — at it.</li>
                  <li>Read the request as it lands, and script the reply.</li>
                </ol>
                {!isSupabaseConfigured && (
                  <Note>
                    This build runs on seeded demo data. No datastore is attached,
                    so the inbound route answers{' '}
                    <Code>503 demo_mode</Code> and nothing is persisted. Use{' '}
                    <Term>Send test request</Term> in the dashboard to exercise the
                    inspector, or set <Code>NEXT_PUBLIC_SUPABASE_URL</Code> and{' '}
                    <Code>NEXT_PUBLIC_SUPABASE_ANON_KEY</Code> to attach a real one.
                  </Note>
                )}
              </Section>

              {/* ---------------------------------------------------------- */}
              <Section id="creating-an-endpoint" title="Creating an endpoint">
                <p>
                  An endpoint needs a name — it is only for your own list — and a
                  choice of public or private. Moqa generates the id and the URL
                  takes this shape:
                </p>
                <CodeBlock
                  className="mt-4"
                  code={`${DISPLAY_ORIGIN}/api/webhook/<endpoint-id>`}
                  label="URL format"
                />
                <p className="mt-4">
                  The id is a UUID, so the URL is unguessable but still public
                  unless you mark the endpoint private. A new endpoint starts
                  with a <Code>200</Code> reply, content type{' '}
                  <Code>application/json</Code>, the body{' '}
                  <Code>{'{"message":"OK"}'}</Code>, no extra headers and no
                  delay.
                </p>
              </Section>

              {/* ---------------------------------------------------------- */}
              <Section id="receiving-requests" title="Receiving requests">
                <p>
                  <Code>GET</Code>, <Code>POST</Code>, <Code>PUT</Code>,{' '}
                  <Code>PATCH</Code> and <Code>DELETE</Code> are routed and
                  captured. A <Code>HEAD</Code> runs the <Code>GET</Code>{' '}
                  handler, and an <Code>OPTIONS</Code> is answered by the
                  framework with <Code>204</Code> and an <Code>Allow</Code>{' '}
                  header.
                </p>
                <CodeBlock className="mt-4" code={POST_EXAMPLE} prompt />
                <p className="mt-4">
                  A request with no body is fine; the query string is captured
                  separately and is often all a health check sends.
                </p>
                <CodeBlock className="mt-4" code={GET_EXAMPLE} prompt />
                <h3 className="mt-8 text-lg font-semibold text-foreground">
                  What gets recorded
                </h3>
                <dl className="mt-4 overflow-hidden rounded-lg border border-border bg-inset">
                  {CAPTURED_FIELDS.map(([name, description]) => (
                    <div
                      key={name}
                      className="flex flex-col gap-0.5 border-b border-border px-3 py-2.5 last:border-b-0 sm:flex-row sm:gap-4"
                    >
                      <dt className="mono shrink-0 text-xs text-foreground sm:w-32">
                        {name}
                      </dt>
                      <dd className="min-w-0 text-sm text-muted-foreground">
                        {description}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4">
                  A body sent as <Code>application/json</Code> is parsed and
                  re-serialised, so its original indentation is not preserved.
                  Every other content type is stored exactly as it arrived.
                </p>
              </Section>

              {/* ---------------------------------------------------------- */}
              <Section id="inspecting-a-request" title="Inspecting a request">
                <p>
                  The feed lists requests newest first. Select one and you get
                  its headers, its query parameters and its body, each on its own
                  view. JSON bodies are pretty-printed; XML and plain text are
                  shown as sent.
                </p>
                <p className="mt-4">
                  A request is stored before any configured delay runs, so it
                  appears in the inspector while the caller is still waiting for
                  its response. That is deliberate: it lets you watch a timeout
                  happen from both ends.
                </p>
              </Section>

              {/* ---------------------------------------------------------- */}
              <Section
                id="configuring-the-response"
                title="Configuring the response"
              >
                <p>
                  Every endpoint carries a response configuration. These are its
                  fields, as the API defines them:
                </p>
                <dl className="mt-4 overflow-hidden rounded-lg border border-border bg-inset">
                  {CONFIG_FIELDS.map(([name, type, description]) => (
                    <div
                      key={name}
                      className="border-b border-border px-3 py-2.5 last:border-b-0"
                    >
                      <dt className="mono flex flex-wrap items-baseline gap-x-2 text-xs text-foreground">
                        {name}
                        <span className="text-2xs text-muted-foreground">
                          {type}
                        </span>
                      </dt>
                      <dd className="mt-1 text-sm text-muted-foreground">
                        {description}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4">
                  Two things worth knowing. The response body is sent back byte
                  for byte and is only validated when you save it, so you can type
                  freely while editing. And configured headers are applied{' '}
                  <em className="not-italic font-medium text-foreground">
                    after
                  </em>{' '}
                  the content type, so a <Code>Content-Type</Code> header you add
                  yourself overrides the content type field. The status must sit
                  in the <Code>200</Code>–<Code>599</Code> range, and{' '}
                  <Code>204</Code>, <Code>205</Code> and <Code>304</Code> are not
                  accepted, because they cannot carry a body.
                </p>
                <CodeBlock
                  className="mt-4"
                  code={RESPONSE_EXAMPLE}
                  label={`${retryEndpoint.name} — ${retryEndpoint.response_config.delay}s delay`}
                />
              </Section>

              {/* ---------------------------------------------------------- */}
              <Section id="private-endpoints" title="Private endpoints">
                <p>
                  A private endpoint issues a bearer token. Callers must send it
                  in the <Code>Authorization</Code> header:
                </p>
                <CodeBlock
                  className="mt-4"
                  code={`Authorization: Bearer <auth-token>`}
                  label="Required header"
                />
                <p className="mt-4">
                  The header is compared as an exact string against{' '}
                  <Code>Bearer &lt;auth-token&gt;</Code>. A lower-cased scheme, a
                  missing space or a truncated token all fail with{' '}
                  <Code>401</Code>, and the request is rejected{' '}
                  <em className="not-italic font-medium text-foreground">
                    before
                  </em>{' '}
                  it is stored — so a rejected call leaves no trace in the
                  inspector.
                </p>
                <CodeBlock className="mt-4" code={PRIVATE_EXAMPLE} prompt />
                <p className="mt-4">
                  The token is shown on the endpoint itself, behind a reveal
                  control, with a copy button beside it. You never have to
                  re-create an endpoint to recover it.
                </p>
              </Section>

              {/* ---------------------------------------------------------- */}
              <Section id="troubleshooting" title="Troubleshooting">
                <dl className="divide-y divide-border border-t border-border">
                  {TROUBLE.map(({ code, symptom, cause }) => (
                    <div key={symptom + (code ?? '')} className="py-4">
                      <dt className="flex flex-wrap items-baseline gap-2 text-sm font-semibold text-foreground">
                        {code && <Code>{code}</Code>}
                        <span>{symptom}</span>
                      </dt>
                      <dd className="mt-1.5 text-sm text-muted-foreground">
                        {cause}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Section>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-20 border-t border-border pb-2 pt-10 first-of-type:mt-10"
    >
      <h2 className="text-2xl font-semibold text-foreground">{title}</h2>
      <div className="mt-4 text-base text-muted-foreground [&_p]:text-base">
        {children}
      </div>
    </section>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-5 rounded-lg border border-border bg-inset px-3 py-2.5 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="mono rounded border border-border bg-inset px-1 py-0.5 text-xs text-foreground">
      {children}
    </code>
  );
}

function Term({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-foreground">{children}</span>;
}
