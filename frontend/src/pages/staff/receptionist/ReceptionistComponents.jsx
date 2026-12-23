import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

import { badgeClass, queueStatusLabel, statusLabel } from "./receptionistUtils";

export function ReceptionistHeader({
  eyebrow,
  title,
  subtitle,
  children,
}) {
  return (
    <header className="staff-page__intro">
      <div>
        <p className="staff-page__eyebrow">{eyebrow}</p>
        <h2 className="staff-page__title">{title}</h2>
        {subtitle && <p className="staff-page__subtitle">{subtitle}</p>}
      </div>
      {children && <div className="receptionist-header-actions">{children}</div>}
    </header>
  );
}

export function ReceptionistLoading({ label = "Loading front desk data…" }) {
  return (
    <section className="staff-panel staff-state" role="status">
      <span className="staff-spinner" aria-hidden="true" />
      <p>{label}</p>
    </section>
  );
}

export function ReceptionistError({
  title = "We couldn’t load this page",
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

export function ReceptionistEmpty({
  title,
  description = "Nothing to show yet.",
}) {
  return (
    <div className="receptionist-empty">
      <span className="receptionist-empty__icon">
        <Inbox size={19} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export function AppointmentStatusBadge({ status }) {
  return (
    <span className={badgeClass("appointment", status)}>
      {statusLabel(status)}
    </span>
  );
}

export function QueueStatusBadge({ status }) {
  return (
    <span className={badgeClass("queue", status)}>
      {queueStatusLabel(status)}
    </span>
  );
}

export function InlineNotice({ tone = "info", children }) {
  return (
    <div className={`receptionist-notice receptionist-notice--${tone}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}
