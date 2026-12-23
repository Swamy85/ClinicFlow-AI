import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

import { nursingStatusLabel } from "./nurseUtils";

export function NurseHeader({ eyebrow, title, subtitle, children }) {
  return (
    <header className="staff-page__intro">
      <div>
        <p className="staff-page__eyebrow">{eyebrow}</p>
        <h2 className="staff-page__title">{title}</h2>
        {subtitle && <p className="staff-page__subtitle">{subtitle}</p>}
      </div>
      {children && <div className="nurse-header-actions">{children}</div>}
    </header>
  );
}

export function NurseLoading({ label = "Loading nursing data…" }) {
  return (
    <section className="staff-panel staff-state" role="status">
      <span className="staff-spinner" aria-hidden="true" />
      <p>{label}</p>
    </section>
  );
}

export function NurseError({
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

export function NurseEmpty({ title, description = "Nothing to show yet." }) {
  return (
    <div className="nurse-empty">
      <span className="nurse-empty__icon">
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
      className={`nurse-notice nurse-notice--${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

export function NursingStatusBadge({ status }) {
  const tone =
    status === "checked_in"
      ? "in-progress"
      : status === "completed"
        ? "completed"
        : status === "cancelled"
          ? "cancelled"
          : "neutral";

  return (
    <span className={`staff-badge staff-badge--${tone}`}>
      {nursingStatusLabel(status)}
    </span>
  );
}
