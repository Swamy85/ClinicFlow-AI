import { useEffect, useId, useRef } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  RefreshCw,
} from "lucide-react";

import {
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  REFUND_STATUS_LABELS,
  invoiceTone,
  labelFor,
  paymentTone,
  refundTone,
} from "./billingUtils";

export function BillingHeader({ eyebrow, title, subtitle, children }) {
  return (
    <header className="staff-page__intro">
      <div>
        <p className="staff-page__eyebrow">{eyebrow}</p>
        <h2 className="staff-page__title">{title}</h2>
        {subtitle && <p className="staff-page__subtitle">{subtitle}</p>}
      </div>
      {children && <div className="billing-header-actions">{children}</div>}
    </header>
  );
}

export function BillingLoading({ label = "Loading billing data..." }) {
  return (
    <section className="staff-panel staff-state" role="status" aria-live="polite">
      <span className="staff-spinner" aria-hidden="true" />
      <p>{label}</p>
    </section>
  );
}

export function BillingError({
  title = "We could not load this page",
  description = "Please check your connection and try again.",
  onRetry,
}) {
  return (
    <section className="staff-panel staff-state staff-state--error" role="alert">
      <AlertCircle size={22} aria-hidden="true" />
      <strong>{title}</strong>
      <p>{description}</p>
      {onRetry && (
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={onRetry}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Try again
        </button>
      )}
    </section>
  );
}

export function BillingEmpty({ title, description = "Nothing to show yet." }) {
  return (
    <div className="billing-empty">
      <span className="billing-empty__icon">
        <Inbox size={19} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export function BillingNotice({ tone = "info", children }) {
  return (
    <div
      className={`billing-notice billing-notice--${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

export function InvoiceStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${invoiceTone(status)}`}>
      {labelFor(INVOICE_STATUS_LABELS, status)}
    </span>
  );
}

export function PaymentStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${paymentTone(status)}`}>
      {labelFor(PAYMENT_STATUS_LABELS, status)}
    </span>
  );
}

export function RefundStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${refundTone(status)}`}>
      {labelFor(REFUND_STATUS_LABELS, status)}
    </span>
  );
}

export function PaymentMethodBadge({ method }) {
  return (
    <span className="staff-badge staff-badge--neutral">
      {labelFor(PAYMENT_METHOD_LABELS, method, "Not recorded")}
    </span>
  );
}

export function Field({ label, hint, error, required = false, children, htmlFor }) {
  return (
    <div className="billing-field">
      <label htmlFor={htmlFor}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
        {hint && <small>{hint}</small>}
      </label>
      {children}
      {error && (
        <p className="billing-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Pagination({ pagination, onPageChange, label = "records" }) {
  if (!pagination || pagination.pages <= 1) return null;
  const { page, pages, total } = pagination;

  return (
    <nav className="billing-pagination" aria-label={`${label} pagination`}>
      <button
        type="button"
        className="staff-button staff-button--secondary staff-button--small"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
      >
        <ChevronLeft size={14} aria-hidden="true" />
        Previous
      </button>
      <span>
        Page {page} of {pages} ({total} {label})
      </span>
      <button
        type="button"
        className="staff-button staff-button--secondary staff-button--small"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= pages}
      >
        Next
        <ChevronRight size={14} aria-hidden="true" />
      </button>
    </nav>
  );
}

export function BillingConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  tone = "primary",
  busy = false,
  onConfirm,
  onCancel,
  children,
}) {
  const titleId = useId();
  const descriptionId = useId();
  const confirmRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    confirmRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previous && typeof previous.focus === "function") previous.focus();
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div className="billing-modal-backdrop" role="presentation">
      <div
        className="billing-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <h3 id={titleId}>{title}</h3>
        {description && <p id={descriptionId}>{description}</p>}
        {children}
        <div className="billing-modal__actions">
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`staff-button staff-button--${tone}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
