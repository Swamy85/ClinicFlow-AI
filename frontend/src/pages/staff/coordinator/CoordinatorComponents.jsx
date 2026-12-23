import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  RefreshCw,
} from "lucide-react";

import {
  APPOINTMENT_STATUS_LABELS,
  PRIORITY_LABELS,
  QUEUE_STATUS_LABELS,
  STAFF_STATUS_LABELS,
  TASK_STATUS_LABELS,
  appointmentTone,
  departmentLabel,
  labelFor,
  priorityTone,
  queueTone,
  staffStatusTone,
  taskTone,
} from "./coordinatorUtils";

export function CoordinatorHeader({ eyebrow, title, subtitle, children }) {
  return (
    <header className="staff-page__intro">
      <div>
        <p className="staff-page__eyebrow">{eyebrow}</p>
        <h2 className="staff-page__title">{title}</h2>
        {subtitle && <p className="staff-page__subtitle">{subtitle}</p>}
      </div>
      {children && <div className="coord-header-actions">{children}</div>}
    </header>
  );
}

export function CoordinatorLoading({ label = "Loading coordination data..." }) {
  return (
    <section
      className="staff-panel staff-state"
      role="status"
      aria-live="polite"
    >
      <span className="staff-spinner" aria-hidden="true" />
      <p>{label}</p>
    </section>
  );
}

export function CoordinatorError({
  title = "We could not load this page",
  description = "Please check your connection and try again.",
  onRetry,
}) {
  return (
    <section
      className="staff-panel staff-state staff-state--error"
      role="alert"
    >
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

export function CoordinatorEmpty({
  title,
  description = "Nothing to show yet.",
}) {
  return (
    <div className="staff-empty">
      <span className="staff-empty__icon">
        <Inbox size={19} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export function CoordinatorNotice({ tone = "info", children }) {
  return (
    <div
      className={`staff-alert staff-alert--${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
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
    <div className="coord-field">
      <label htmlFor={htmlFor}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
        {hint && <small>{hint}</small>}
      </label>
      {children}
      {error && (
        <p className="coord-field-error" role="alert">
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
    <nav className="coord-pagination" aria-label={`${label} pagination`}>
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

export function TaskStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${taskTone(status)}`}>
      {labelFor(TASK_STATUS_LABELS, status)}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  return (
    <span className={`staff-badge staff-badge--${priorityTone(priority)}`}>
      {labelFor(PRIORITY_LABELS, priority)}
    </span>
  );
}

export function DepartmentBadge({ department }) {
  if (!department) {
    return <span className="staff-badge staff-badge--neutral">Unassigned</span>;
  }
  return (
    <span className="staff-badge staff-badge--task">
      {departmentLabel(department)}
    </span>
  );
}

export function AppointmentStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${appointmentTone(status)}`}>
      {labelFor(APPOINTMENT_STATUS_LABELS, status)}
    </span>
  );
}

export function QueueStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${queueTone(status)}`}>
      {labelFor(QUEUE_STATUS_LABELS, status)}
    </span>
  );
}

export function StaffStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${staffStatusTone(status)}`}>
      {labelFor(STAFF_STATUS_LABELS, status)}
    </span>
  );
}
