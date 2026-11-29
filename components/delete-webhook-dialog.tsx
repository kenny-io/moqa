'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { useMoqaStore } from '@/lib/store';
import { usePendingAction } from '@/lib/use-pending-action';
import type { WebhookEndpoint } from '@/lib/types';

interface DeleteWebhookDialogProps {
  webhook: WebhookEndpoint;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (webhook: WebhookEndpoint) => void;
  /** The control that opened the dialog; focus returns to it on cancel. */
  trigger?: HTMLElement | null;
  /** Where focus should go once the row that opened this dialog is gone. */
  onFocusAfterDelete?: () => void;
}

export function DeleteWebhookDialog({
  webhook,
  open,
  onOpenChange,
  onDeleted,
  trigger,
  onFocusAfterDelete,
}: DeleteWebhookDialogProps) {
  const { deleteEndpoint, requestCountFor } = useMoqaStore();
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const deleted = useRef(false);
  const { pending, run, isBusy } = usePendingAction();
  const [error, setError] = useState<string | null>(null);

  // The count stays live while the dialog is open (requests keep arriving),
  // then holds its last value once the endpoint is gone, so the sentence does
  // not rewrite itself to "no requests" during the exit animation. It is
  // `null` while the total is not known, and the sentence is then left out.
  const liveCount = requestCountFor(webhook.id);
  const [heldCount, setHeldCount] = useState<{ value: number | null } | null>(null);
  const count = heldCount ? heldCount.value : liveCount;

  useLayoutEffect(() => {
    if (!open) return;
    deleted.current = false;
    setHeldCount(null);
    setError(null);
    // Remember the control that opened the dialog before focus moves into it.
    // Not every browser focuses a button on click, so an explicit trigger wins.
    returnFocusTo.current =
      trigger ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  }, [open, webhook.id, trigger]);

  const handleDelete = async (event: React.MouseEvent<HTMLButtonElement>) => {
    // The action would close the dialog on click; it closes on success instead.
    event.preventDefault();
    if (isBusy()) return;
    setError(null);
    deleted.current = true;
    setHeldCount({ value: liveCount });

    const result = await run(() => deleteEndpoint(webhook.id));
    if (!result) return;
    if (result.error) {
      // Nothing was removed: stay open, and let cancel return focus to the row.
      deleted.current = false;
      setHeldCount(null);
      setError(result.error);
      return;
    }
    toast.success('Endpoint deleted', { description: webhook.name });
    onDeleted?.(webhook);
    onOpenChange(false);
  };

  // A delete in flight finishes before the dialog can be dismissed.
  const handleOpenChange = (next: boolean) => {
    if (isBusy() && !next) return;
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent
        className="max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocusTo.current;
          if (!deleted.current && target?.isConnected) target.focus();
          else onFocusAfterDelete?.();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this endpoint?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">{webhook.name}</span>{' '}
                will stop accepting requests, and its URL cannot be recovered.
              </p>
              {count !== null && (
                <p>
                  {count === 0 ? (
                    'It has no captured requests.'
                  ) : (
                    <>
                      Its{' '}
                      <span className="tnum font-medium text-foreground">
                        {count} captured {count === 1 ? 'request' : 'requests'}
                      </span>{' '}
                      {count === 1 ? 'is' : 'are'} deleted with it.
                    </>
                  )}
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-xs text-danger-fg">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: 'destructive' })}
            disabled={pending}
            onClick={handleDelete}
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {pending ? 'Deleting' : 'Delete endpoint'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
