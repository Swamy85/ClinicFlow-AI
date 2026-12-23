import { useEffect, useId, useRef, useState } from "react";
import {
  BadgeCheck,
  ClipboardList,
  Clock3,
  Plus,
  RefreshCw,
  Repeat2,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import {
  getAdminAssignableStaff,
  getAdminStaffActivity,
  getAdminStaffPermissions,
  getAdminStaffTaskOverview,
  getAdminStaffTasks,
  assignAdminStaffTask,
  createAdminStaff,
  reassignAdminStaffTask,
  updateAdminStaffDesignation,
  updateAdminStaffPermissions,
  updateAdminStaffStatus,
} from "../../services/adminStaffService";
import {
  ACCOUNT_STATUS_LABELS,
  accountStatusTone,
  formatDateTime,
  getApiError,
} from "./adminUtils";
import {
  DEPARTMENT_OPTIONS,
  DESIGNATION_DEPARTMENT_MAP,
  DESIGNATION_OPTIONS,
  groupStaffPermissionCatalogue,
} from "./adminUserUtils";
import {
  AdminUserConfirmDialog,
  AdminUserEmpty,
  AdminUserError,
  AdminUserLoading,
  AdminUserNotice,
} from "./AdminUserComponents";
import {
  STAFF_TASK_PRIORITY_LABELS,
  STAFF_TASK_STATUS_LABELS,
} from "../../utils/staff";
import "../staff/StaffPages.css";
import "./AdminUserPages.css";

const TASK_CATEGORY_OPTIONS = Object.freeze([
  { value: "appointment_flow", label: "Appointment flow" },
  { value: "department_coordination", label: "Department coordination" },
  { value: "staffing", label: "Staffing" },
  { value: "patient_experience", label: "Patient experience" },
  { value: "compliance", label: "Compliance" },
  { value: "other", label: "Other" },
]);

const TASK_PRIORITY_OPTIONS = Object.freeze([
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
]);

const TASK_STATUS_OPTIONS = Object.freeze([
  { value: "", label: "All task statuses" },
  { value: "pending", label: "Pending" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
]);

const STATUS_TONE = Object.freeze({
  pending: "pending",
  in_progress: "in-progress",
  completed: "completed",
  cancelled: "cancelled",
});

function StaffStatusBadge({ status }) {
  return (
    <span className={`staff-badge staff-badge--${STATUS_TONE[status] || "neutral"}`}>
      {STAFF_TASK_STATUS_LABELS[status] || status}
    </span>
  );
}

function useDialogFocus(open, onClose, busy) {
  const firstFieldRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const timer = window.setTimeout(() => firstFieldRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, busy]);

  return firstFieldRef;
}

export function AdminStaffCreateDialog({ open, onClose, onCreated }) {
  const titleId = useId();
  const descriptionId = useId();
  const [values, setValues] = useState({
    fullName: "",
    email: "",
    password: "",
    designation: DESIGNATION_OPTIONS[0].value,
    department: DESIGNATION_DEPARTMENT_MAP[DESIGNATION_OPTIONS[0].value] || "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const firstFieldRef = useDialogFocus(open, onClose, saving);

  if (!open) return null;

  const update = (field) => (event) => {
    const value = event.target.value;

    setValues((current) => {
      if (field !== "designation") return { ...current, [field]: value };

      return {
        ...current,
        designation: value,
        department: DESIGNATION_DEPARTMENT_MAP[value] || "",
      };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");

    try {
      const data = await createAdminStaff({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        designation: values.designation,
        department: values.department || undefined,
      });
      onCreated(data);
    } catch (requestError) {
      setError(
        getApiError(requestError, "Could not create the staff account.")
      );
    } finally {
      setSaving(false);
    }
  };

  const isCoordinator = values.designation === "clinic_coordinator";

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
        <h3 id={titleId}>Create staff account</h3>
        <p id={descriptionId}>
          The staff member must verify their email address before the account
          can be activated. Designation permissions remain the baseline and are
          not expanded during creation.
        </p>

        <form className="staff-form" onSubmit={handleSubmit}>
          <label className="staff-label" htmlFor="admin-staff-full-name">
            Full name
            <input
              ref={firstFieldRef}
              id="admin-staff-full-name"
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

          <label className="staff-label" htmlFor="admin-staff-email">
            Email address
            <input
              id="admin-staff-email"
              className="staff-input"
              type="email"
              value={values.email}
              onChange={update("email")}
              maxLength={254}
              autoComplete="email"
              required
            />
          </label>

          <label className="staff-label" htmlFor="admin-staff-password">
            Initial password
            <input
              id="admin-staff-password"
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

          <div className="admin-doctors-form-grid">
            <label className="staff-label" htmlFor="admin-staff-designation">
              Designation
              <select
                id="admin-staff-designation"
                className="staff-input"
                value={values.designation}
                onChange={update("designation")}
                required
              >
                {DESIGNATION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="staff-label" htmlFor="admin-staff-department">
              Operational department
              <select
                id="admin-staff-department"
                className="staff-input"
                value={values.department}
                onChange={update("department")}
                disabled={isCoordinator}
                required={!isCoordinator}
              >
                <option value="">
                  {isCoordinator ? "Cross-department coordination" : "Select department"}
                </option>
                {DEPARTMENT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="staff-help">
            Share the initial password through a secure channel. It is hashed
            before storage and is never returned by the API.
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
              {saving ? "Creating..." : "Create staff account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminStaffWorkloadStrip() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await getAdminStaffTaskOverview();
        if (active) setData(response);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load operational workload.")
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <section className="staff-panel admin-staff-workload">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Operational workload</h3>
          <p className="staff-panel__subtitle">
            Open task load by department. Assignment is restricted to active
            staff with the matching workspace permission.
          </p>
        </div>
        <button
          type="button"
          className="staff-button staff-button--ghost staff-button--small"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={13} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {loading ? (
        <AdminUserLoading label="Loading operational workload..." />
      ) : error ? (
        <AdminUserError message={error} />
      ) : (
        <div className="admin-staff-workload__grid">
          {(data?.departments || []).map((department) => (
            <div className="admin-staff-workload__card" key={department.department}>
              <div>
                <strong>{department.departmentLabel}</strong>
                <span>
                  {department.staffCount} active staff
                </span>
              </div>
              <dl>
                <div>
                  <dt>Open</dt>
                  <dd>{department.openTasks}</dd>
                </div>
                <div>
                  <dt>Completed</dt>
                  <dd>{department.completed}</dd>
                </div>
                <div>
                  <dt>Total</dt>
                  <dd>{department.total}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function AdminStaffDesignationPanel({
  staffId,
  staff,
  canEdit,
  onUpdated,
}) {
  const [draft, setDraft] = useState(null);
  const designation = draft?.designation ?? staff?.designation ?? "";
  const department = draft?.department ?? staff?.department ?? "";
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const expectedDepartment = DESIGNATION_DEPARTMENT_MAP[designation] || "";

  const handleDesignationChange = (event) => {
    const value = event.target.value;
    setDraft({
      designation: value,
      department: DESIGNATION_DEPARTMENT_MAP[value] || "",
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");
    setNotice("");

    if (department !== expectedDepartment) {
      setError("The selected department does not match the designation.");
      return;
    }

    if (!designation) {
      setError("Select a designation.");
      return;
    }

    setConfirmOpen(true);
  };

  const confirmChange = async () => {
    setBusy(true);
    setError("");

    try {
      const data = await updateAdminStaffDesignation(staffId, {
        designation,
        department: department || undefined,
        reason: reason || undefined,
      });
      setNotice("Designation updated successfully.");
      setDraft(null);
      setReason("");
      setConfirmOpen(false);
      onUpdated?.(data?.staff);
    } catch (requestError) {
      setError(
        getApiError(requestError, "Could not update the designation.")
      );
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="staff-panel admin-staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Designation and department</h3>
          <p className="staff-panel__subtitle">
            Historical tasks and audit records are preserved. Changing a
            designation does not grant permissions beyond its baseline.
          </p>
        </div>
        <BadgeCheck size={18} aria-hidden="true" />
      </div>

      <AdminUserNotice tone={notice ? "success" : undefined}>{notice}</AdminUserNotice>
      <AdminUserNotice tone="error">{error}</AdminUserNotice>

      <form className="admin-staff-form" onSubmit={handleSubmit}>
        <label className="staff-label" htmlFor={`staff-designation-${staffId}`}>
          Designation
          <select
            id={`staff-designation-${staffId}`}
            className="staff-input"
            value={designation}
            onChange={handleDesignationChange}
            disabled={!canEdit || busy}
          >
            {DESIGNATION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="staff-label" htmlFor={`staff-department-${staffId}`}>
          Operational department
          <select
            id={`staff-department-${staffId}`}
            className="staff-input"
            value={department}
            onChange={(event) =>
              setDraft((current) => ({
                designation: current?.designation ?? staff?.designation ?? "",
                department: event.target.value,
              }))
            }
            disabled={!canEdit || busy || !expectedDepartment}
          >
            <option value="">
              {expectedDepartment ? "Select department" : "Cross-department coordination"}
            </option>
            {DEPARTMENT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="staff-label admin-staff-form__wide" htmlFor={`staff-designation-reason-${staffId}`}>
          Reason (optional)
          <input
            id={`staff-designation-reason-${staffId}`}
            className="staff-input"
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={300}
            placeholder="Recorded in the staff audit trail"
            disabled={!canEdit || busy}
          />
        </label>

        {canEdit && (
          <div className="admin-staff-form__actions">
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={busy}
            >
              Save designation
            </button>
          </div>
        )}
      </form>

      <AdminUserConfirmDialog
        open={confirmOpen}
        title={`Change ${staff?.fullName || "this staff member"}'s designation?`}
        description={`The designation will change from ${
          staff?.designationLabel || "the current designation"
        } to ${
          DESIGNATION_OPTIONS.find((option) => option.value === designation)?.label
        }. Existing tasks and history are preserved.`}
        confirmLabel="Update designation"
        busy={busy}
        onConfirm={confirmChange}
        onCancel={() => {
          if (!busy) setConfirmOpen(false);
        }}
      />
    </section>
  );
}

const STAFF_STATUS_TARGETS = Object.freeze({
  pending_verification: [],
  active: [
    { value: "inactive", label: "Deactivate account", tone: "danger" },
    { value: "suspended", label: "Suspend account", tone: "danger" },
  ],
  inactive: [
    { value: "active", label: "Activate account", tone: "primary" },
    { value: "suspended", label: "Suspend account", tone: "danger" },
  ],
  suspended: [
    { value: "active", label: "Reactivate account", tone: "primary" },
    { value: "inactive", label: "Deactivate account", tone: "danger" },
  ],
});

export function AdminStaffStatusPanel({
  staffId,
  staff,
  canManage,
  onUpdated,
}) {
  const targets = STAFF_STATUS_TARGETS[staff?.status] || [];
  const [targetOverride, setTargetOverride] = useState(null);
  const target = targetOverride ?? targets[0]?.value ?? "";
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selected = targets.find((option) => option.value === target);
  const activationBlocked =
    target === "active" && !staff?.isEmailVerified;

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!target) {
      setError("Select a status change.");
      return;
    }

    if (activationBlocked) {
      setError(
        "The staff email must be verified before the account can be activated."
      );
      return;
    }

    setConfirmOpen(true);
  };

  const confirmChange = async () => {
    setBusy(true);
    setError("");

    try {
      const response = await updateAdminStaffStatus(staffId, {
        status: target,
        reason: reason || undefined,
      });

      setNotice("Staff account status updated successfully.");
      setTargetOverride(null);
      setReason("");
      setConfirmOpen(false);
      onUpdated?.(response?.staff);
    } catch (requestError) {
      setError(
        getApiError(requestError, "Could not update the staff account status.")
      );
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="staff-panel admin-staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Account status</h3>
          <p className="staff-panel__subtitle">
            Status changes are validated server-side. Deactivation and
            suspension revoke active sessions; history and clinical records are
            preserved.
          </p>
        </div>
        <span
          className={`staff-badge staff-badge--${accountStatusTone(
            staff?.status
          )}`}
        >
          {ACCOUNT_STATUS_LABELS[staff?.status] || "Unknown"}
        </span>
      </div>

      <AdminUserNotice tone={notice ? "success" : undefined}>
        {notice}
      </AdminUserNotice>
      <AdminUserNotice tone="error">{error}</AdminUserNotice>

      {targets.length === 0 ? (
        <p className="admin-users-help">
          Pending email verification cannot be bypassed. The account becomes
          active automatically after the staff member verifies their email
          address, or an authorized administrator can mark it inactive.
        </p>
      ) : (
        <form className="admin-staff-form" onSubmit={handleSubmit}>
          <label className="staff-label" htmlFor={`staff-status-${staffId}`}>
            New status
            <select
              id={`staff-status-${staffId}`}
              className="staff-input"
              value={target}
              onChange={(event) => setTargetOverride(event.target.value)}
              disabled={!canManage || busy}
            >
              {targets.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} · {ACCOUNT_STATUS_LABELS[option.value]}
                </option>
              ))}
            </select>
          </label>

          <label
            className="staff-label admin-staff-form__wide"
            htmlFor={`staff-status-reason-${staffId}`}
          >
            Reason (optional)
            <input
              id={`staff-status-reason-${staffId}`}
              className="staff-input"
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              placeholder="Recorded in the staff audit trail"
              disabled={!canManage || busy}
            />
          </label>

          {activationBlocked && (
            <p className="admin-users-help" role="status">
              Email verification is still required before activation.
            </p>
          )}

          {canManage && (
            <div className="admin-staff-form__actions">
              <button
                type="submit"
                className={`staff-button staff-button--${
                  selected?.tone === "primary" ? "primary" : "danger"
                }`}
                disabled={busy || activationBlocked}
              >
                {selected?.label || "Update status"}
              </button>
            </div>
          )}
        </form>
      )}

      <AdminUserConfirmDialog
        open={confirmOpen}
        title={`${selected?.label || "Update status"} for ${
          staff?.fullName || "this staff member"
        }?`}
        description={
          target === "active"
            ? "The account will be able to sign in again with its current permissions. Historical records are unchanged."
            : "The account will be signed out and blocked from protected Staff Portal APIs. Clinical, billing and audit records are preserved."
        }
        confirmLabel={selected?.label || "Update status"}
        tone={target === "active" ? "primary" : "danger"}
        busy={busy}
        onConfirm={confirmChange}
        onCancel={() => {
          if (!busy) setConfirmOpen(false);
        }}
      />
    </section>
  );
}

export function AdminStaffPermissionsPanel({
  staffId,
  canManage,
  onUpdated,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [granted, setGranted] = useState([]);
  const [revoked, setRevoked] = useState([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await getAdminStaffPermissions(staffId);
        if (!active) return;
        setData(response);
        setGranted(response.staff?.permissions?.granted || []);
        setRevoked(response.staff?.permissions?.revoked || []);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load staff permissions.")
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [staffId, refreshKey]);

  const baseline = data?.staff?.permissions?.baseline || [];
  const effective = [
    ...new Set([...baseline, ...granted]),
  ].filter((permission) => !revoked.includes(permission));
  const catalogue = data?.catalogue || [];
  const grouped = groupStaffPermissionCatalogue(catalogue);
  const labelFor = (permission) =>
    catalogue.find((entry) => entry.value === permission)?.label || permission;
  const critical = new Set(data?.criticalPermissions || []);

  const isChecked = (permission) =>
    baseline.includes(permission)
      ? !revoked.includes(permission)
      : granted.includes(permission);

  const toggle = (permission) => {
    if (!canManage || busy) return;

    if (baseline.includes(permission)) {
      setRevoked((current) =>
        current.includes(permission)
          ? current.filter((item) => item !== permission)
          : [...current, permission]
      );
    } else {
      setGranted((current) =>
        current.includes(permission)
          ? current.filter((item) => item !== permission)
          : [...current, permission]
      );
    }
  };

  const confirmSave = async () => {
    setBusy(true);
    setError("");

    try {
      const response = await updateAdminStaffPermissions(staffId, {
        granted,
        revoked,
      });
      setData((current) => (current ? { ...current, ...response } : current));
      setNotice(
        response?.changes?.added?.length || response?.changes?.removed?.length
          ? "Staff permissions updated successfully."
          : "Permissions reviewed with no effective change."
      );
      setConfirmOpen(false);
      setRefreshKey((value) => value + 1);
      onUpdated?.(response?.staff);
    } catch (requestError) {
      setError(
        getApiError(requestError, "Could not update staff permissions.")
      );
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="staff-panel admin-staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Permission management</h3>
          <p className="staff-panel__subtitle">
            Designation permissions are the baseline. Grants add access and
            revocations remove baseline access. Changes are enforced on the next
            request and recorded in the staff audit trail.
          </p>
        </div>
        <ShieldCheck size={18} aria-hidden="true" />
      </div>

      <AdminUserNotice tone={notice ? "success" : undefined}>{notice}</AdminUserNotice>
      <AdminUserNotice tone="error">{error}</AdminUserNotice>

      {loading ? (
        <AdminUserLoading label="Loading staff permissions..." />
      ) : !data ? (
        <AdminUserError message="Staff permissions are unavailable." />
      ) : (
        <>
          <div className="admin-staff-permission-summary">
            <span>
              <strong>{effective.length}</strong> effective permissions
            </span>
            <span>
              <strong>{baseline.length}</strong> designation baseline
            </span>
            {granted.length > 0 && <span>{granted.length} granted override</span>}
            {revoked.length > 0 && <span>{revoked.length} revoked baseline</span>}
          </div>

          <div className="admin-staff-permission-groups">
            {grouped.map((group) => (
              <fieldset
                className="admin-staff-permission-group"
                key={group.key}
              >
                <legend>{group.label}</legend>
                <div className="admin-staff-permission-group__grid">
                  {group.items.map((entry) => {
                    const checked = isChecked(entry.value);
                    const isBaseline = baseline.includes(entry.value);

                    return (
                      <label
                        className={`admin-staff-permission${
                          checked ? " is-checked" : ""
                        }`}
                        key={entry.value}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(entry.value)}
                          disabled={!canManage || busy}
                        />
                        <span>
                          <strong>{entry.label}</strong>
                          <small>
                            {isBaseline ? "Designation baseline" : "Additional grant"}
                            {critical.has(entry.value) ? " · Critical" : ""}
                          </small>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          {canManage && (
            <div className="admin-staff-form__actions">
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={() => setConfirmOpen(true)}
                disabled={busy}
              >
                Save permissions
              </button>
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => {
                  setGranted(data?.staff?.permissions?.granted || []);
                  setRevoked(data?.staff?.permissions?.revoked || []);
                  setNotice("");
                  setError("");
                }}
                disabled={busy}
              >
                Reset changes
              </button>
            </div>
          )}
        </>
      )}

      <AdminUserConfirmDialog
        open={confirmOpen}
        title="Save staff permission changes?"
        description="Permission updates take effect immediately for protected Staff Portal APIs. Critical access remains protected by server-side checks."
        confirmLabel="Save permissions"
        busy={busy}
        onConfirm={confirmSave}
        onCancel={() => {
          if (!busy) setConfirmOpen(false);
        }}
      >
        <div className="admin-staff-permission-changes">
          {granted.filter((permission) => !baseline.includes(permission)).length === 0 &&
          revoked.length === 0 ? (
            <p className="admin-users-help">No permission changes are staged.</p>
          ) : (
            <ul>
              {granted
                .filter((permission) => !baseline.includes(permission))
                .map((permission) => (
                  <li key={`grant-${permission}`}>Grant: {labelFor(permission)}</li>
                ))}
              {revoked.map((permission) => (
                <li key={`revoke-${permission}`}>
                  Revoke: {labelFor(permission)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </AdminUserConfirmDialog>
    </section>
  );
}

export function AdminStaffActivityPanel({ staffId, refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await getAdminStaffActivity(staffId);
        if (active) setData(response);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load staff audit activity.")
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [staffId, refreshKey]);

  return (
    <section className="staff-panel admin-staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Staff management audit</h3>
          <p className="staff-panel__subtitle">
            Append-only account activity for creation, designation, permission
            and status changes.
          </p>
        </div>
        <ClipboardList size={18} aria-hidden="true" />
      </div>

      {loading ? (
        <AdminUserLoading label="Loading staff audit activity..." />
      ) : error ? (
        <AdminUserError message={error} />
      ) : (data?.activities || []).length === 0 ? (
        <AdminUserEmpty
          title="No staff management events yet"
          description="Account creation, designation, permission and status changes will appear here."
        />
      ) : (
        <ol className="admin-users-history">
          {data.activities.map((entry) => (
            <li key={entry.id}>
              <span className="admin-users-history__icon" aria-hidden="true">
                <UserRound size={14} />
              </span>
              <div>
                <strong>{entry.description}</strong>
                <span>
                  {formatDateTime(entry.createdAt)}
                  {entry.performedBy ? ` · ${entry.performedBy.fullName}` : ""}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function AdminStaffTasksPanel({
  staffId,
  canAssign,
  onActivity,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignValues, setAssignValues] = useState({
    title: "",
    description: "",
    category: "other",
    priority: "normal",
    dueAt: "",
  });
  const [assignBusy, setAssignBusy] = useState(false);
  const [reassignTask, setReassignTask] = useState(null);
  const [assignable, setAssignable] = useState([]);
  const [assignableLoading, setAssignableLoading] = useState(false);
  const [reassignTarget, setReassignTarget] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const [reassignBusy, setReassignBusy] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await getAdminStaffTasks(staffId, {
          status: statusFilter,
        });
        if (active) setData(response);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load assigned tasks.")
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [staffId, statusFilter, refreshKey]);

  const openReassign = async (task) => {
    setReassignTask(task);
    setReassignTarget("");
    setReassignReason("");
    setAssignable([]);
    setAssignableLoading(true);

    try {
      const response = await getAdminAssignableStaff({
        department: task.department || "",
      });
      setAssignable(
        (response?.staff || []).filter(
          (member) => member.id !== task.assignee?.id
        )
      );
    } catch (requestError) {
      setNotice(getApiError(requestError, "Could not load eligible staff."));
    } finally {
      setAssignableLoading(false);
    }
  };

  const submitAssign = async (event) => {
    event.preventDefault();
    if (assignBusy) return;

    setAssignBusy(true);
    setNotice("");
    setError("");

    try {
      await assignAdminStaffTask(staffId, {
        title: assignValues.title,
        description: assignValues.description,
        category: assignValues.category,
        priority: assignValues.priority,
        dueAt: assignValues.dueAt
          ? new Date(assignValues.dueAt).toISOString()
          : undefined,
      });

      setNotice("Task assigned successfully.");
      setAssignOpen(false);
      setAssignValues({
        title: "",
        description: "",
        category: "other",
        priority: "normal",
        dueAt: "",
      });
      setRefreshKey((value) => value + 1);
      onActivity?.();
    } catch (requestError) {
      setError(getApiError(requestError, "Could not assign the task."));
    } finally {
      setAssignBusy(false);
    }
  };

  const submitReassign = async () => {
    if (!reassignTask || !reassignTarget || reassignBusy) return;

    setReassignBusy(true);
    setError("");

    try {
      await reassignAdminStaffTask(reassignTask.id, {
        assigneeId: reassignTarget,
        reason: reassignReason || undefined,
      });

      setNotice("Task reassigned successfully.");
      setReassignTask(null);
      setRefreshKey((value) => value + 1);
      onActivity?.();
    } catch (requestError) {
      setError(getApiError(requestError, "Could not reassign the task."));
      setReassignTask(null);
    } finally {
      setReassignBusy(false);
    }
  };

  const summary = data?.summary || {};
  const tasks = data?.tasks || [];

  return (
    <section className="staff-panel admin-staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Operational tasks</h3>
          <p className="staff-panel__subtitle">
            Assignment is limited to this staff member's department and the
            existing task transition model. Completed and cancelled tasks are
            terminal.
          </p>
        </div>
        <Clock3 size={18} aria-hidden="true" />
      </div>

      <AdminUserNotice tone={notice ? "success" : undefined}>{notice}</AdminUserNotice>
      <AdminUserNotice tone="error">{error}</AdminUserNotice>

      <div className="admin-staff-task-summary">
        <span><strong>{summary.pending || 0}</strong> pending</span>
        <span><strong>{summary.inProgress || 0}</strong> in progress</span>
        <span><strong>{summary.completed || 0}</strong> completed</span>
        <span><strong>{summary.cancelled || 0}</strong> cancelled</span>
      </div>

      <div className="admin-staff-task-toolbar">
        <label className="staff-label" htmlFor={`staff-task-status-${staffId}`}>
          <span>Task status</span>
          <select
            id={`staff-task-status-${staffId}`}
            className="staff-input"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            {TASK_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div className="admin-staff-task-toolbar__actions">
          <button
            type="button"
            className="staff-button staff-button--ghost staff-button--small"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Refresh
          </button>
          {canAssign && (
            <button
              type="button"
              className="staff-button staff-button--primary staff-button--small"
              onClick={() => setAssignOpen((open) => !open)}
            >
              <Plus size={14} aria-hidden="true" />
              Assign task
            </button>
          )}
        </div>
      </div>

      {assignOpen && canAssign && (
        <form className="admin-staff-task-form" onSubmit={submitAssign}>
          <label className="staff-label" htmlFor={`staff-task-title-${staffId}`}>
            Task title
            <input
              id={`staff-task-title-${staffId}`}
              className="staff-input"
              type="text"
              value={assignValues.title}
              onChange={(event) =>
                setAssignValues((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              minLength={2}
              maxLength={160}
              required
            />
          </label>

          <div className="admin-doctors-form-grid">
            <label className="staff-label" htmlFor={`staff-task-category-${staffId}`}>
              Category
              <select
                id={`staff-task-category-${staffId}`}
                className="staff-input"
                value={assignValues.category}
                onChange={(event) =>
                  setAssignValues((current) => ({
                    ...current,
                    category: event.target.value,
                  }))
                }
              >
                {TASK_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="staff-label" htmlFor={`staff-task-priority-${staffId}`}>
              Priority
              <select
                id={`staff-task-priority-${staffId}`}
                className="staff-input"
                value={assignValues.priority}
                onChange={(event) =>
                  setAssignValues((current) => ({
                    ...current,
                    priority: event.target.value,
                  }))
                }
              >
                {TASK_PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="staff-label" htmlFor={`staff-task-due-${staffId}`}>
              Due date and time
              <input
                id={`staff-task-due-${staffId}`}
                className="staff-input"
                type="datetime-local"
                value={assignValues.dueAt}
                onChange={(event) =>
                  setAssignValues((current) => ({
                    ...current,
                    dueAt: event.target.value,
                  }))
                }
              />
            </label>
          </div>

          <label className="staff-label" htmlFor={`staff-task-description-${staffId}`}>
            Description
            <textarea
              id={`staff-task-description-${staffId}`}
              className="staff-input admin-doctors-textarea"
              value={assignValues.description}
              onChange={(event) =>
                setAssignValues((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              maxLength={2000}
              placeholder="Operational context only. Do not include unnecessary patient information."
            />
          </label>

          <div className="admin-staff-form__actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setAssignOpen(false)}
              disabled={assignBusy}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={assignBusy}
            >
              {assignBusy ? "Assigning..." : "Assign task"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <AdminUserLoading label="Loading assigned tasks..." />
      ) : tasks.length === 0 ? (
        <AdminUserEmpty
          title="No tasks found"
          description="Assign an operational task or adjust the status filter."
        />
      ) : (
        <div className="admin-users-table-wrap">
          <table className="admin-users-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due</th>
                <th className="admin-users-table__actions-heading">Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => {
                const open = ["pending", "in_progress"].includes(task.status);

                return (
                  <tr key={task.id}>
                    <td>
                      <div className="admin-staff-task-cell">
                        <strong>{task.title}</strong>
                        <small>{task.description || "No description"}</small>
                      </div>
                    </td>
                    <td className="admin-users-table__muted">
                      {task.categoryLabel}
                    </td>
                    <td className="admin-users-table__muted">
                      {STAFF_TASK_PRIORITY_LABELS[task.priority] || task.priority}
                    </td>
                    <td><StaffStatusBadge status={task.status} /></td>
                    <td className="admin-users-table__muted">
                      {task.dueAt ? formatDateTime(task.dueAt) : "Not scheduled"}
                    </td>
                    <td>
                      <div className="admin-users-row-actions">
                        {canAssign && open ? (
                          <button
                            type="button"
                            className="staff-button staff-button--secondary staff-button--small"
                            onClick={() => openReassign(task)}
                          >
                            <Repeat2 size={13} aria-hidden="true" />
                            Reassign
                          </button>
                        ) : (
                          <span className="admin-users-table__muted">
                            {open ? "Read only" : "Terminal"}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AdminUserConfirmDialog
        open={Boolean(reassignTask)}
        title={`Reassign "${reassignTask?.title || "task"}"?`}
        description={
          assignableLoading
            ? "Loading eligible staff..."
            : "Only active staff in the same department with the required workspace permission can receive this task. Completed and cancelled tasks cannot be reassigned."
        }
        confirmLabel="Reassign task"
        busy={reassignBusy}
        onConfirm={submitReassign}
        onCancel={() => {
          if (!reassignBusy) setReassignTask(null);
        }}
      >
        {assignableLoading ? (
          <AdminUserLoading label="Loading eligible staff..." />
        ) : assignable.length === 0 ? (
          <AdminUserEmpty
            title="No other eligible assignee"
            description="Add or activate staff in this department before reassigning."
          />
        ) : (
          <div className="admin-staff-reassign">
            <label className="staff-label" htmlFor={`staff-reassign-${reassignTask?.id}`}>
              New assignee
              <select
                id={`staff-reassign-${reassignTask?.id}`}
                className="staff-input"
                value={reassignTarget}
                onChange={(event) => setReassignTarget(event.target.value)}
              >
                <option value="">Select a staff member</option>
                {assignable.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName} · {member.designationLabel}
                    {member.openTasks ? ` (${member.openTasks} open)` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="staff-label" htmlFor={`staff-reassign-reason-${reassignTask?.id}`}>
              Reason (optional)
              <input
                id={`staff-reassign-reason-${reassignTask?.id}`}
                className="staff-input"
                type="text"
                value={reassignReason}
                onChange={(event) => setReassignReason(event.target.value)}
                maxLength={300}
              />
            </label>
          </div>
        )}
      </AdminUserConfirmDialog>
    </section>
  );
}
