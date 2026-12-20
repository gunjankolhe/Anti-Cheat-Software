import React, { useEffect, useRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded font-medium transition-colors disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary: 'bg-ink text-white hover:bg-ink-hover',
        danger: 'bg-bad text-white hover:bg-bad/90',
        outline: 'border border-line bg-surface text-fg hover:border-muted',
        quiet: 'text-fg hover:bg-ink/[0.07]',
        onInk: 'bg-white text-ink hover:bg-page',
      },
      size: {
        sm: 'h-8 px-2.5 text-xs max-md:h-11 max-md:px-3',
        md: 'h-11 px-4 text-sm md:h-10',
        lg: 'h-12 px-6 text-base',
        icon: 'h-11 w-11 md:h-8 md:w-8',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = ({ className, variant, size, type = 'button', ...props }: ButtonProps) => (
  <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
);

const fieldClass =
  'w-full rounded border border-muted/60 bg-surface px-3 py-2.5 text-base text-fg placeholder:text-muted hover:border-muted';

export const Input = ({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cn(fieldClass, className)} {...props} />
);

export const Textarea = ({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cn(fieldClass, className)} {...props} />
);

export function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

/** An OMR bubble: filled with ink when marked. */
export function Bubble({
  letter,
  filled,
  className,
}: {
  letter: string;
  filled: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-medium',
        filled ? 'border-ink bg-ink text-white' : 'border-muted text-muted',
        className
      )}
    >
      {letter}
    </span>
  );
}

const STATUS = {
  live: ['bg-good', 'Live'],
  draft: ['bg-muted', 'Not started'],
  ended: ['bg-muted', 'Ended'],
  writing: ['bg-good', 'Writing'],
  idle: ['bg-warn', 'Offline'],
  submitted: ['bg-ink', 'Submitted'],
  locked: ['bg-bad', 'Locked'],
} as const;

export function Status({ value, className }: { value: keyof typeof STATUS; className?: string }) {
  const [dot, label] = STATUS[value];
  return (
    <span className={cn('inline-flex items-center gap-2 whitespace-nowrap text-sm', className)}>
      <span className={cn('h-2 w-2 rounded-full', dot)} />
      {label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  dismissable = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
  /** false: no close button, Esc or click outside. */
  dismissable?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => {
        if (!dismissable) e.preventDefault();
      }}
      onMouseDown={(e) => {
        if (dismissable && e.target === ref.current) onClose();
      }}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-md bg-surface p-0 text-fg',
        className
      )}
    >
      {open && (
        <div className="relative p-6">
          <h2 className="mb-5 pr-10 text-2xl leading-tight">{title}</h2>
          {children}
          {dismissable && (
            <Button
              variant="quiet"
              size="icon"
              aria-label="Close"
              onClick={onClose}
              className="absolute right-4 top-4"
            >
              <X className="h-5 w-5" />
            </Button>
          )}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmModal({
  open,
  title,
  body,
  action,
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: React.ReactNode;
  action: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="text-muted">{body}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={() => {
            onClose();
            onConfirm();
          }}
        >
          {action}
        </Button>
      </div>
    </Modal>
  );
}
