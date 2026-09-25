import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  children,
  className,
  side = 'center',
}: {
  children: React.ReactNode;
  className?: string;
  side?: 'center' | 'right' | 'bottom';
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
      <DialogPrimitive.Content
        data-side={side}
        className={cn(
          'dialog-content fixed z-50 border border-line bg-surface p-6 shadow-lift focus:outline-none',
          side === 'center' &&
            'left-1/2 top-1/2 w-[min(94vw,32rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl',
          side === 'right' &&
            'right-0 top-0 h-full w-[min(94vw,28rem)] rounded-l-3xl border-y-0 border-r-0',
          side === 'bottom' &&
            'bottom-0 left-0 w-full rounded-t-3xl border-x-0 border-b-0',
          className,
        )}
      >
        {children}
        <DialogPrimitive.Close
          className="absolute right-4 top-4 rounded-full p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
          aria-label="Close dialog"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;
