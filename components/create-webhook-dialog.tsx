'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useMoqaStore } from '@/lib/store';
import { usePendingAction } from '@/lib/use-pending-action';
import type { WebhookEndpoint } from '@/lib/types';

const NAME_MAX = 64;

interface CreateWebhookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (endpoint: WebhookEndpoint) => void;
  /** The control that opened the dialog; focus returns to it on close. */
  triggerRef?: React.RefObject<HTMLElement | null>;
  /** Called on close when the control that opened the dialog is no longer visible. */
  onFocusFallback?: () => void;
}

export function CreateWebhookDialog({
  open,
  onOpenChange,
  onCreated,
  triggerRef,
  onFocusFallback,
}: CreateWebhookDialogProps) {
  const { createEndpoint } = useMoqaStore();
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const { pending, run, isBusy } = usePendingAction();
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const returnFocusTo = useRef<HTMLElement | null>(null);

  const trimmed = name.trim();
  const canSubmit = trimmed.length > 0 && !pending;

  // Reset on close, and again on open: the form stays interactive while the
  // exit animation runs, so a late keystroke must not leak into the next open.
  useLayoutEffect(() => {
    setName('');
    setIsPrivate(false);
    setError(null);
    if (!open) return;
    // Remember the control that opened the dialog before focus moves into it.
    // Not every browser focuses a button on click, so an explicit trigger wins.
    returnFocusTo.current =
      triggerRef?.current ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  }, [open, triggerRef]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    const result = await run(() => createEndpoint({ name: trimmed, isPrivate }));
    if (!result) return;
    if (!result.endpoint) {
      // Stay open with what was typed, so it can be sent again.
      setError(result.error ?? 'The endpoint could not be created. Try again.');
      return;
    }
    toast.success('Endpoint created', { description: result.endpoint.name });
    onCreated(result.endpoint);
    onOpenChange(false);
  };

  // A create in flight finishes before the dialog can be dismissed.
  const handleOpenChange = (next: boolean) => {
    if (isBusy() && !next) return;
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          nameRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const trigger = returnFocusTo.current;
          // The trigger can be hidden by now: a narrow layout swaps the list
          // for the inspector after a create. The page then places focus.
          if (trigger?.isConnected && trigger.offsetParent !== null) trigger.focus();
          else onFocusFallback?.();
        }}
      >
        <DialogHeader>
          <DialogTitle>New endpoint</DialogTitle>
          <DialogDescription>
            You get a unique URL as soon as it is created. Point any service at it.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="endpoint-name">Name</Label>
            <Input
              ref={nameRef}
              id="endpoint-name"
              name="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError(null);
              }}
              placeholder="Stripe payments"
              maxLength={NAME_MAX}
              autoComplete="off"
              required
            />
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="endpoint-private" className="text-sm text-foreground">
                Private endpoint
              </Label>
              <p id="endpoint-private-help" className="text-xs text-muted-foreground">
                Requests must send{' '}
                <code className="mono text-foreground">
                  Authorization: Bearer &lt;token&gt;
                </code>
                . The token is shown in the endpoint header after creation.
              </p>
            </div>
            <Switch
              id="endpoint-private"
              checked={isPrivate}
              onCheckedChange={setIsPrivate}
              aria-describedby="endpoint-private-help"
              className="mt-0.5"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-danger-fg">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {pending ? 'Creating' : 'Create endpoint'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
