import { useEffect, useId, useRef } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  RefreshCw,
} from "lucide-react";

import {
  ALERT_TYPE_LABELS,
  BATCH_STATUS_LABELS,
  DISPENSING_STATUS_LABELS,
  STOCK_STATUS_LABELS,
  alertTone,
  batchTone,
  dispensingTone,
  labelFor,
  stockTone,
} from "./pharmacyUtils";

export function PharmacyHeader({ eyebrow, title, subtitle, children }) {
  return (
    <header className="staff-page__intro">
      <div>
        <p className="staff-page__eyebrow">{eyebrow}</p>
        <h2 className="staff-page__title">{title}</h2>
        {subtitle && <p className="staff-page__subtitle">{subtitle}</p>}
      </div>
      {children && <div className="pharmacy-header-actions">{children}</div>}
    </header>
  );
}

export function PharmacyLoading({ label = "Loading pharmacy data..." }) {
  return (
    <section className="staff-panel staff-state" role="status" aria-live="polite">
      <span className="staff-spinner" aria-hidden="true" />
      <p>{label}</p>
    </section>
  );
}

export function PharmacyError({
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

export function PharmacyEmpty({ title, description = "Nothing to show yet." }) {
  return (
    <div className="pharmacy-empty">
      <span className="pharmacy-empty__icon">
        <Inbox size={19} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export function PharmacyNotice({ tone = "info", children }) {
  return (
    <div
      className={`pharmacy-notice pharmacy-notice--${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

export function DispensingStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${dispensingTone(status)}`}>
      {labelFor(DISPENSING_STATUS_LABELS, status)}
    </span>
  );
}

export function BatchStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${batchTone(status)}`}>
      {labelFor(BATCH_STATUS_LABELS, status)}
    </span>
  );
}

export function StockStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${stockTone(status)}`}>
      {labelFor(STOCK_STATUS_LABELS, status)}
    </span>
  );
}

export function AlertTypeBadge({ type }) {
  return (
    <span className={`staff-badge staff-badge--${alertTone(type)}`}>
      {labelFor(ALERT_TYPE_LABELS, type)}
    </span>
  );
}

export function Field({ label, hint, error, required = false, children, htmlFor }) {
  return (
    <div className="pharmacy-field">
      <label htmlFor={htmlFor}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
        {hint && <small>{hint}</small>}
      </label>
      {children}
      {error && (
        <p className="pharmacy-field-error" role="alert">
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
    <nav className="pharmacy-pagination" aria-label={`${label} pagination`}>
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

export function PharmacyConfirmDialog({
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
    <div className="pharmacy-modal-backdrop" role="presentation">
      <div
        className="pharmacy-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <h3 id={titleId}>{title}</h3>
        {description && <p id={descriptionId}>{description}</p>}
        {children}
        <div className="pharmacy-modal__actions">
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
