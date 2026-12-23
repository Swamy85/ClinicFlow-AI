import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Plus,
  ShieldAlert,
} from "lucide-react";

import { createAdminAccount } from "../../services/adminUserService";
import { ACCOUNT_STATUS_LABELS, accountStatusTone, getApiError } from "./adminUtils";
import { ADMIN_DEFAULT_PERMISSIONS } from "./adminUserUtils";

export function AccountStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${accountStatusTone(status)}`}>
      {ACCOUNT_STATUS_LABELS[status] || "Unknown"}
    </span>
  );
}

export function AdminUserNotice({ tone = "info", children }) {
  if (!children) return null;

  return (
    <div className={`admin-users-notice admin-users-notice--${tone}`} role="status">
      {children}
    </div>
  );
}

export function AdminUserLoading({ label = "Loading accounts..." }) {
  return (
    <div className="staff-state" role="status">
      <div className="staff-spinner" />
      <p>{label}</p>
    </div>
  );
}

export function AdminUserError({ message }) {
  return (
    <div className="staff-state staff-state--error" role="alert">
      <AlertCircle size={26} aria-hidden="true" />
      <strong>We could not load this view</strong>
      <p>{message}</p>
    </div>
  );
}

export function AdminUserEmpty({ title, description }) {
  return (
    <div className="staff-empty">
      <span className="staff-empty__icon" aria-hidden="true">
        <Inbox size={20} />
      </span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
    </div>
  );
}

export function AdminUserPagination({ pagination, onPageChange }) {
  if (!pagination || pagination.total === 0) return null;

  return (
    <nav className="admin-users-pagination" aria-label="Account pages">
      <p>
        Page {pagination.page} of {Math.max(pagination.totalPages, 1)} ·{" "}
        {pagination.total} account{pagination.total === 1 ? "" : "s"}
      </p>
      <div className="admin-users-pagination__controls">
        <button
          type="button"
          className="staff-button staff-button--secondary staff-button--small"
          onClick={() => onPageChange(pagination.page - 1)}
          disabled={!pagination.hasPreviousPage}
        >
          <ChevronLeft size={14} aria-hidden="true" />
          Previous
        </button>
        <button
          type="button"
          className="staff-button staff-button--secondary staff-button--small"
          onClick={() => onPageChange(pagination.page + 1)}
          disabled={!pagination.hasNextPage}
        >
          Next
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export function AdminUserConfirmDialog({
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
    <div className="admin-users-modal-backdrop" role="presentation">
      <div
        className="admin-users-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <span
          className={`admin-users-modal__icon${
            tone === "danger" ? " is-danger" : ""
          }`}
          aria-hidden="true"
        >
          {tone === "danger" ? <ShieldAlert size={20} /> : <CheckCircle2 size={20} />}
        </span>
        <h3 id={titleId}>{title}</h3>
        {description && <p id={descriptionId}>{description}</p>}
        {children}
        <div className="admin-users-modal__actions">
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

export function AdminUserCreateDialog({ open, onClose, onCreated }) {
  const titleId = useId();
  const descriptionId = useId();
  const firstFieldRef = useRef(null);
  const [values, setValues] = useState({
    fullName: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;

    const timer = window.setTimeout(() => firstFieldRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape" && !saving) onClose();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, saving]);

  if (!open) return null;

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");

    try {
      const data = await createAdminAccount(values);
      onCreated(data?.account);
    } catch (requestError) {
      setError(getApiError(requestError, "Could not create the administrator account."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-users-modal-backdrop" role="presentation">
      <div
        className="admin-users-modal admin-users-modal--form"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <span className="admin-users-modal__icon" aria-hidden="true">
          <Plus size={20} />
        </span>
        <h3 id={titleId}>Create administrator account</h3>
        <p id={descriptionId}>
          New administrators receive only the dashboard baseline unless an
          authorized administrator grants more access later. No financial,
          audit or clinical permissions are granted automatically.
        </p>

        <form className="staff-form" onSubmit={handleSubmit}>
          <label className="staff-label" htmlFor="admin-user-full-name">
            Full name
            <input
              ref={firstFieldRef}
              id="admin-user-full-name"
              className="staff-input"
              type="text"
              value={values.fullName}
              onChange={update("fullName")}
              minLength={2}
              maxLength={100}
              autoComplete="name"
              required
            />
          </label>

          <label className="staff-label" htmlFor="admin-user-email">
            Email address
            <input
              id="admin-user-email"
              className="staff-input"
              type="email"
              value={values.email}
              onChange={update("email")}
              maxLength={254}
              autoComplete="email"
              required
            />
          </label>

          <label className="staff-label" htmlFor="admin-user-password">
            Initial password
            <input
              id="admin-user-password"
              className="staff-input"
              type="password"
              value={values.password}
              onChange={update("password")}
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              required
            />
          </label>

          <p className="staff-help">
            Default permissions:{" "}
            {ADMIN_DEFAULT_PERMISSIONS.map((permission) =>
              permission === "admin:dashboard:view"
                ? "Dashboard overview"
                : permission
            ).join(", ")}
            . Share the initial password through a secure channel.
          </p>

          {error && (
            <div className="admin-users-notice admin-users-notice--error" role="alert">
              {error}
            </div>
          )}

          <div className="admin-users-modal__actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={saving}
            >
              {saving ? "Creating..." : "Create administrator"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
