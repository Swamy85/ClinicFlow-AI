import { useEffect, useId, useRef } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  RefreshCw,
} from "lucide-react";

import {
  LAB_ORDER_STATUS_LABELS,
  LAB_PRIORITY_LABELS,
  LAB_REPORT_STATUS_LABELS,
  LAB_RESULT_STATUS_LABELS,
  LAB_SAMPLE_STATUS_LABELS,
  LAB_VERIFICATION_LABELS,
  labelFor,
} from "./labUtils";

export function LabHeader({ eyebrow, title, subtitle, children }) {
  return (
    <header className="staff-page__intro">
      <div>
        <p className="staff-page__eyebrow">{eyebrow}</p>
        <h2 className="staff-page__title">{title}</h2>
        {subtitle && <p className="staff-page__subtitle">{subtitle}</p>}
      </div>
      {children && <div className="lab-header-actions">{children}</div>}
    </header>
  );
}

export function LabLoading({ label = "Loading laboratory data..." }) {
  return (
    <section className="staff-panel staff-state" role="status" aria-live="polite">
      <span className="staff-spinner" aria-hidden="true" />
      <p>{label}</p>
    </section>
  );
}

export function LabError({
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

export function LabEmpty({ title, description = "Nothing to show yet." }) {
  return (
    <div className="lab-empty">
      <span className="lab-empty__icon">
        <Inbox size={19} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export function InlineNotice({ tone = "info", children }) {
  return (
    <div
      className={`lab-notice lab-notice--${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

const orderTone = (status) =>
  status === "completed"
    ? "completed"
    : status === "processing"
      ? "in-progress"
      : status === "cancelled"
        ? "cancelled"
        : "pending";

export function OrderStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${orderTone(status)}`}>
      {labelFor(LAB_ORDER_STATUS_LABELS, status)}
    </span>
  );
}

const priorityTone = (priority) =>
  priority === "stat"
    ? "urgent"
    : priority === "urgent"
      ? "high"
      : "neutral";

export function PriorityBadge({ priority = "routine" }) {
  return (
    <span className={`staff-badge staff-badge--${priorityTone(priority)}`}>
      {labelFor(LAB_PRIORITY_LABELS, priority, "Routine")}
    </span>
  );
}

const sampleTone = (status) =>
  status === "processed"
    ? "completed"
    : status === "processing"
      ? "in-progress"
      : status === "rejected" || status === "recollection_required"
        ? "cancelled"
        : status === "received"
          ? "normal"
          : "pending";

export function SampleStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${sampleTone(status)}`}>
      {labelFor(LAB_SAMPLE_STATUS_LABELS, status)}
    </span>
  );
}

const resultTone = (status) =>
  status === "approved"
    ? "completed"
    : status === "submitted"
      ? "in-progress"
      : status === "rejected"
        ? "cancelled"
        : "neutral";

export function ResultStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${resultTone(status)}`}>
      {labelFor(LAB_RESULT_STATUS_LABELS, status)}
    </span>
  );
}

const verificationTone = (status) =>
  status === "approved"
    ? "completed"
    : status === "rejected"
      ? "cancelled"
      : "pending";

export function ReportVerificationBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${verificationTone(status)}`}>
      {labelFor(LAB_VERIFICATION_LABELS, status)}
    </span>
  );
}

export function ReportReleaseBadge({ status }) {
  return (
    <span
      className={`staff-badge staff-badge--${
        status === "available" ? "completed" : "pending"
      }`}
    >
      {labelFor(LAB_REPORT_STATUS_LABELS, status)}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  required = false,
  children,
  htmlFor,
}) {
  return (
    <div className="lab-field">
      <label htmlFor={htmlFor}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
        {hint && <small>{hint}</small>}
      </label>
      {children}
      {error && (
        <p className="lab-field-error" role="alert">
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
    <nav className="lab-pagination" aria-label={`${label} pagination`}>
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

export function LabConfirmDialog({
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
    <div className="lab-modal-backdrop" role="presentation">
      <div
        className="lab-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <h3 id={titleId}>{title}</h3>
        {description && <p id={descriptionId}>{description}</p>}
        {children}
        <div className="lab-modal__actions">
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
