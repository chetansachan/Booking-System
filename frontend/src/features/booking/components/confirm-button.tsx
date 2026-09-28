import { useRef } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { gsap, useGSAP } from '@/lib/motion/gsap';
import { cn } from '@/lib/utils';

export type ConfirmState = 'idle' | 'pending' | 'success' | 'error';

const labels: Record<ConfirmState, string> = {
  idle: 'Confirm booking',
  pending: 'Confirming…',
  success: 'Confirmed',
  error: 'Try again',
};

export function ConfirmButton({
  state,
  onClick,
  disabled,
  className,
  label = 'Confirm booking',
  ...props
}: {
  state: ConfirmState;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  label?: string;
} & Omit<ButtonProps, 'onClick' | 'loading' | 'children'>) {
  const ref = useRef<HTMLButtonElement>(null);

  useGSAP(
    () => {
      if (!ref.current) return;
      if (state === 'success') {
        gsap.fromTo(
          ref.current,
          { scale: 0.97 },
          { scale: 1, duration: 0.35, ease: 'back.out(2)', clearProps: 'transform' },
        );
      }
    },
    { dependencies: [state] },
  );

  return (
    <Button
      ref={ref}
      onClick={onClick}
      loading={state === 'pending'}
      disabled={disabled}
      aria-live="polite"
      className={cn(
        'w-full gap-2',
        state === 'success' && 'bg-success text-white hover:bg-success',
        state === 'error' && 'bg-danger text-white hover:bg-danger',
        className,
      )}
      {...props}
    >
      {state === 'success' ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
      {state === 'error' ? <RotateCcw className="h-4 w-4" aria-hidden="true" /> : null}
      {state === 'pending' ? labels.pending : state === 'success' ? labels.success : state === 'error' ? labels.error : label}
    </Button>
  );
}
