"use client";

import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { useEffect, useRef } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const variantClass = {
    primary: "ds-button-primary",
    secondary: "ds-button-secondary",
    ghost: "ds-button-ghost",
    danger: "ds-button-danger",
  }[variant];
  const sizeClass = size === "md" ? "" : `ds-button-${size}`;

  return (
    <button
      type={type}
      className={`ds-button ${variantClass} ${sizeClass} ${className}`.trim()}
      {...props}
    />
  );
}

export function Input({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`ds-control ${className}`.trim()} {...props} />;
}

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`ds-control min-h-24 resize-y ${className}`.trim()}
      {...props}
    />
  );
}

export function Select({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`ds-control ${className}`.trim()} {...props}>
      {children}
    </select>
  );
}

export function SearchField({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={`ds-search ${className}`.trim()}>
      <svg
        className="ds-search-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </svg>
      <input type="search" className="ds-control" {...props} />
    </div>
  );
}

export function Label({
  className = "",
  ...props
}: HTMLAttributes<HTMLLabelElement> & { htmlFor?: string }) {
  return <label className={`ds-label ${className}`.trim()} {...props} />;
}

export function Card({
  className = "",
  raised = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & { raised?: boolean }) {
  return (
    <div
      className={`${raised ? "ds-card-raised" : "ds-card"} ${className}`.trim()}
      {...props}
    />
  );
}

type BadgeVariant = "neutral" | "success" | "warning" | "error" | "info";

export function Badge({
  variant = "neutral",
  className = "",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={`ds-badge ds-badge-${variant} ${className}`.trim()}
      {...props}
    />
  );
}

export function StatusIndicator({
  status,
  label,
  pulse = false,
}: {
  status: "neutral" | "success" | "warning" | "error" | "info";
  label: ReactNode;
  pulse?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium">
      <span
        className={`ds-status-dot ${
          status === "neutral" ? "" : `ds-status-dot-${status}`
        } ${pulse ? "animate-pulse" : ""}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function Table({
  className = "",
  wrap = true,
  ...props
}: HTMLAttributes<HTMLDivElement> & { wrap?: boolean }) {
  return (
    <div
      className={`${wrap ? "overflow-x-auto" : ""} ${className}`.trim()}
      {...props}
    />
  );
}

export function TableElement({
  className = "",
  ...props
}: HTMLAttributes<HTMLTableElement>) {
  return <table className={`ds-table ${className}`.trim()} {...props} />;
}

export function Tabs({
  items,
  value,
  onChange,
  "aria-label": ariaLabel,
}: {
  items: Array<{ value: string; label: ReactNode }>;
  value: string;
  onChange: (value: string) => void;
  "aria-label": string;
}) {
  return (
    <div className="ds-tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          data-active={value === item.value}
          className="ds-tab"
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Tooltip({
  content,
  children,
  className = "",
}: {
  content: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`ds-tooltip ${className}`.trim()}
      data-tooltip={content}
      tabIndex={0}
    >
      {children}
    </span>
  );
}

export function Dialog({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  className = "",
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    closeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="ds-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className={`ds-dialog max-w-lg ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ds-dialog-title"
        aria-describedby={description ? "ds-dialog-description" : undefined}
        tabIndex={-1}
      >
        <header className="flex items-start justify-between gap-4 border-b border-[var(--ds-border)] px-5 py-4">
          <div>
            <h2 id="ds-dialog-title" className="ds-heading text-lg">
              {title}
            </h2>
            {description && (
              <p id="ds-dialog-description" className="mt-1 text-sm text-[var(--ds-text-muted)]">
                {description}
              </p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            className="ds-button ds-button-ghost ds-button-icon"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>
        <div className="px-5 py-4">{children}</div>
        {footer && (
          <footer className="flex justify-end gap-2 border-t border-[var(--ds-border)] px-5 py-4">
            {footer}
          </footer>
        )}
      </section>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? "danger" : "primary"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <span />
    </Dialog>
  );
}

export function Toast({
  variant = "neutral",
  title,
  description,
  action,
  onClose,
}: {
  variant?: "neutral" | "success" | "warning" | "error";
  title: string;
  description?: string;
  action?: ReactNode;
  onClose?: () => void;
}) {
  const iconColor =
    variant === "success"
      ? "var(--ds-success)"
      : variant === "warning"
        ? "var(--ds-warning)"
        : variant === "error"
          ? "var(--ds-error)"
          : "var(--ds-info)";

  return (
    <div
      className={`ds-toast ${variant !== "neutral" ? `ds-toast-${variant}` : ""}`}
      role={variant === "error" ? "alert" : "status"}
    >
      <span
        className="mt-1 h-2 w-2 shrink-0 rounded-full"
        style={{ background: iconColor }}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {description && (
          <p className="mt-0.5 text-xs text-[var(--ds-text-muted)]">{description}</p>
        )}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onClose && (
        <button
          type="button"
          className="ds-button ds-button-ghost ds-button-icon ds-button-sm"
          onClick={onClose}
          aria-label="Dismiss notification"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}

export function ToastViewport({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`fixed bottom-4 right-4 z-[90] flex w-[calc(100%-32px)] max-w-[420px] flex-col gap-2 ${className}`}
      aria-live="polite"
    >
      {children}
    </div>
  );
}

export function Skeleton({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={`ds-skeleton ${className}`.trim()} {...props} />;
}

export function EmptyState({
  title,
  description,
  action,
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ds-empty ${className}`.trim()}>
      <h3 className="ds-heading text-sm">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-[var(--ds-text-muted)]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  action,
  className = "",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ds-error-state ${className}`.trim()} role="alert">
      <h3 className="ds-heading text-sm">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-[var(--ds-text-muted)]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Pagination({
  page,
  pageCount,
  onPageChange,
  className = "",
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  className?: string;
}) {
  return (
    <nav className={`ds-pagination ${className}`.trim()} aria-label="Pagination">
      <Button
        size="sm"
        onClick={() => onPageChange(Math.max(1, page - 1))}
        disabled={page <= 1}
      >
        Previous
      </Button>
      <span className="text-xs text-[var(--ds-text-muted)]" aria-live="polite">
        Page {page} of {pageCount}
      </span>
      <Button
        size="sm"
        onClick={() => onPageChange(Math.min(pageCount, page + 1))}
        disabled={page >= pageCount}
      >
        Next
      </Button>
    </nav>
  );
}

export function Breadcrumbs({
  items,
  className = "",
}: {
  items: Array<{ label: ReactNode; href?: string }>;
  className?: string;
}) {
  return (
    <nav className={`ds-breadcrumb ${className}`.trim()} aria-label="Breadcrumb">
      {items.map((item, index) => (
        <span key={index} className="inline-flex items-center gap-2">
          {index > 0 && <span aria-hidden="true">/</span>}
          {item.href ? (
            <a href={item.href}>{item.label}</a>
          ) : (
            <span aria-current="page" className="text-[var(--ds-text-secondary)]">
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}
