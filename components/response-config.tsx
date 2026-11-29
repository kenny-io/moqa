'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Braces, Loader2, RotateCcw } from 'lucide-react';
import type { WebhookEndpoint } from '@/lib/types';
import { useMoqaStore } from '@/lib/store';
import { usePendingAction } from '@/lib/use-pending-action';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StatusBadge } from '@/components/moqa/method-badge';
import {
  CONTENT_TYPES,
  delayText,
  draftFromConfig,
  draftToConfig,
  formatJson,
  hasErrors,
  isDraftDirty,
  parseStatus,
  statusText,
  validateDraft,
  type ContentType,
  type DraftField,
  type ResponseDraft,
} from '@/components/inspector/logic';
import { cn } from '@/lib/utils';

interface ResponseConfigProps {
  /** Always the fresh endpoint from the store; its config is the saved truth. */
  endpoint: WebhookEndpoint;
  /** Lets the pane mark the Response tab while there are unsaved edits. */
  onDirtyChange?: (dirty: boolean) => void;
}

const UNTOUCHED: Record<DraftField, boolean> = {
  status: false,
  body: false,
  delay: false,
};
const ALL_TOUCHED: Record<DraftField, boolean> = {
  status: true,
  body: true,
  delay: true,
};

const FIELD_ERROR =
  'border-danger-fg hover:border-danger-fg focus-visible:border-danger-fg';

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} className="text-xs text-danger-fg">
      {message}
    </p>
  );
}

export function ResponseConfig({ endpoint, onDirtyChange }: ResponseConfigProps) {
  const { updateResponseConfig } = useMoqaStore();
  const { pending: saving, run: runSave } = usePendingAction();
  const [saveError, setSaveError] = useState<string | null>(null);
  const saved = endpoint.response_config;

  // The edit buffer. `saved` (props) stays the single source of truth for what
  // the endpoint replies with; this is only what the user is typing.
  const [draft, setDraft] = useState<ResponseDraft>(() => draftFromConfig(saved));
  const [touched, setTouched] = useState(UNTOUCHED);

  const ids = {
    status: useId(),
    statusError: useId(),
    contentType: useId(),
    body: useId(),
    bodyError: useId(),
    bodyHint: useId(),
    delay: useId(),
    delayError: useId(),
  };
  const statusRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const delayRef = useRef<HTMLInputElement>(null);
  const footerStatusRef = useRef<HTMLParagraphElement>(null);

  // Save and Reset disable themselves once they have acted. A disabled button
  // drops keyboard focus to the page, so park it on the status line first.
  const keepFocusNearby = () => {
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && active.form) {
      footerStatusRef.current?.focus();
    }
  };

  // Validity is always known (it gates Save); an error is only *shown* once
  // its field has been blurred or a save was attempted. Typing is never blocked.
  const errors = validateDraft(draft);
  const invalid = hasErrors(errors);
  const dirty = isDraftDirty(draft, saved);
  const shown = {
    status: touched.status ? errors.status : null,
    body: touched.body ? errors.body : null,
    delay: touched.delay ? errors.delay : null,
  };

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const edit = (patch: Partial<ResponseDraft>) => {
    setSaveError(null);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const touch = (field: DraftField) =>
    setTouched((current) => (current[field] ? current : { ...current, [field]: true }));

  const draftStatus = parseStatus(draft.status);
  const isJson = draft.contentType === 'application/json';

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const next = draftToConfig(draft, saved);
    if (!next) {
      setTouched(ALL_TOUCHED);
      if (errors.status) statusRef.current?.focus();
      else if (errors.delay) delayRef.current?.focus();
      else bodyRef.current?.focus();
      return;
    }
    if (!dirty) return;
    keepFocusNearby();
    setSaveError(null);
    const submitted = draft;
    const result = await runSave(() => updateResponseConfig(endpoint.id, next));
    if (!result) return;
    if (!result.endpoint) {
      // The edits stay in the form so the save can be tried again.
      setSaveError(result.error ?? 'The response could not be saved. Try again.');
      return;
    }
    // Settle the form on what was stored, unless it was edited while saving.
    const stored = result.endpoint.response_config;
    setDraft((current) => (current === submitted ? draftFromConfig(stored) : current));
    setTouched(UNTOUCHED);
    toast.success('Response saved');
  };

  const handleReset = () => {
    keepFocusNearby();
    setSaveError(null);
    setDraft(draftFromConfig(saved));
    setTouched(UNTOUCHED);
  };

  const handleFormat = () => {
    const formatted = formatJson(draft.body);
    if (formatted === null) {
      touch('body');
      bodyRef.current?.focus();
      return;
    }
    edit({ body: formatted });
  };

  const footerText = saveError
    ? saveError
    : saving
      ? 'Saving'
      : !dirty
        ? 'No unsaved changes'
        : errors.status
          ? 'Status code needs fixing before you can save'
          : errors.delay
            ? 'Delay needs fixing before you can save'
            : errors.body
              ? 'Response body is not valid JSON yet'
              : 'Unsaved changes';

  return (
    <form
      noValidate
      onSubmit={handleSave}
      aria-label="Response configuration"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <p className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
          <span>This endpoint will reply</span>
          <StatusBadge status={saved.status_code} />
          <span className="text-foreground">{statusText(saved.status_code)}</span>
          <span>as</span>
          <span className="mono text-foreground">{saved.content_type}</span>
          <span className="tnum">{delayText(saved.delay)}</span>
        </p>

        <div className="flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-5 sm:px-5">
          <div className="grid shrink-0 gap-x-5 gap-y-5 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,0.7fr)]">
            <div className="space-y-2">
              <Label htmlFor={ids.status}>Status code</Label>
              <div className="flex items-center gap-2">
                <Input
                  ref={statusRef}
                  id={ids.status}
                  name="status_code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft.status}
                  onChange={(e) => edit({ status: e.target.value })}
                  onBlur={() => touch('status')}
                  aria-invalid={shown.status ? true : undefined}
                  aria-describedby={shown.status ? ids.statusError : undefined}
                  className={cn('mono w-20 shrink-0', shown.status && FIELD_ERROR)}
                />
                {draftStatus !== null && (
                  <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <StatusBadge status={draftStatus} />
                    <span className="truncate">{statusText(draftStatus)}</span>
                  </span>
                )}
              </div>
              <FieldError id={ids.statusError} message={shown.status} />
            </div>

            <div className="space-y-2">
              <Label htmlFor={ids.contentType}>Content type</Label>
              <Select
                value={draft.contentType}
                onValueChange={(value) => edit({ contentType: value as ContentType })}
              >
                <SelectTrigger
                  id={ids.contentType}
                  className={cn(
                    'mono h-9 rounded-lg bg-panel px-3 py-0 text-xs transition-colors duration-150 ease-instrument hover:border-border-strong',
                    // The shared trigger draws focus as a ring (a box-shadow on a
                    // bordered control). Use the themed outline like every other field.
                    'focus:ring-0 focus:ring-offset-0 focus:[box-shadow:none] focus-visible:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTENT_TYPES.map((type) => (
                    <SelectItem
                      key={type}
                      value={type}
                      className="mono text-xs focus:bg-inset focus:text-foreground"
                    >
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor={ids.delay}>Delay (seconds)</Label>
              <Input
                ref={delayRef}
                id={ids.delay}
                name="delay"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={draft.delay}
                onChange={(e) => edit({ delay: e.target.value })}
                onBlur={() => touch('delay')}
                aria-invalid={shown.delay ? true : undefined}
                aria-describedby={shown.delay ? ids.delayError : undefined}
                className={cn('mono w-20', shown.delay && FIELD_ERROR)}
              />
              <FieldError id={ids.delayError} message={shown.delay} />
            </div>
          </div>

          <div className="flex min-h-[260px] flex-1 flex-col gap-2">
            <div className="flex min-h-[28px] items-center justify-between gap-3">
              <Label htmlFor={ids.body}>Response body</Label>
              {isJson && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="-mr-2 h-7"
                  disabled={draft.body.trim() === ''}
                  onClick={handleFormat}
                >
                  <Braces className="h-4 w-4" />
                  Format
                </Button>
              )}
            </div>
            <Textarea
              ref={bodyRef}
              id={ids.body}
              name="body"
              value={draft.body}
              onChange={(e) => edit({ body: e.target.value })}
              onBlur={() => touch('body')}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              aria-invalid={shown.body ? true : undefined}
              aria-describedby={shown.body ? ids.bodyError : ids.bodyHint}
              className={cn(
                'mono min-h-[200px] flex-1 resize-none px-3 py-2.5 text-[16px] leading-6 sm:text-xs sm:leading-5',
                shown.body && FIELD_ERROR
              )}
            />
            {shown.body ? (
              <FieldError id={ids.bodyError} message={shown.body} />
            ) : (
              <p id={ids.bodyHint} className="text-xs text-muted-foreground">
                {isJson
                  ? 'Checked as JSON when you leave the field and when you save.'
                  : 'Sent exactly as written.'}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-4 py-3 sm:px-5">
        <p
          ref={footerStatusRef}
          role={saveError ? 'alert' : 'status'}
          tabIndex={-1}
          className={cn('text-xs', saveError ? 'text-danger-fg' : 'text-muted-foreground')}
        >
          {footerText}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!dirty || saving}
            onClick={handleReset}
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </Button>
          <Button type="submit" size="sm" disabled={!dirty || invalid || saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Saving' : 'Save response'}
          </Button>
        </div>
      </div>
    </form>
  );
}
