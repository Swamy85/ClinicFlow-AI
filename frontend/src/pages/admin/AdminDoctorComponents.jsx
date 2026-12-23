import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Edit3,
  IndianRupee,
  Plus,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";

import {
  createAdminDoctor,
  getAdminDoctorAvailability,
  updateAdminDoctor,
  updateAdminDoctorFees,
} from "../../services/adminDoctorService";
import { formatDate, formatDateTime, formatMoney, getApiError } from "./adminUtils";
import {
  DOCTOR_DEPARTMENT_OPTIONS,
  DOCTOR_SPECIALTY_OPTIONS,
} from "./adminUserUtils";
import { AdminUserError, AdminUserLoading, AdminUserNotice } from "./AdminUserComponents";

const MAX_ADDITIONAL = 12;
const MAX_FEE = 1_000_000;

const WEEKDAY_LABELS = Object.freeze({
  0: "Sunday",
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
});

const withPrimary = (primary) =>
  DOCTOR_SPECIALTY_OPTIONS.filter((option) => option.value !== primary);

function SpecialtyPicker({ primary, additional, onChange, disabled }) {
  const toggleAdditional = (value) => {
    if (additional.includes(value)) {
      onChange({
        primary,
        additional: additional.filter((item) => item !== value),
      });
      return;
    }

    if (additional.length >= MAX_ADDITIONAL) return;

    onChange({ primary, additional: [...additional, value] });
  };

  return (
    <div className="admin-doctors-specialties">
      <label className="staff-label" htmlFor="admin-doctor-primary-specialty">
        Primary specialty
        <select
          id="admin-doctor-primary-specialty"
          className="staff-input"
          value={primary}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              primary: event.target.value,
              additional: additional.filter(
                (value) => value !== event.target.value
              ),
            })
          }
        >
          <option value="">Select a specialty</option>
          {DOCTOR_SPECIALTY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="admin-doctors-specialties__fieldset">
        <legend>
          Additional specialties
          <span>
            {additional.length}/{MAX_ADDITIONAL}
          </span>
        </legend>
        <div className="admin-doctors-specialties__grid">
          {withPrimary(primary).map((option) => {
            const checked = additional.includes(option.value);
            return (
              <label
                key={option.value}
                className="admin-doctors-checkbox"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={
                    disabled || (!checked && additional.length >= MAX_ADDITIONAL)
                  }
                  onChange={() => toggleAdditional(option.value)}
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
        <p className="staff-help">
          Additional specialties are optional and must differ from the primary
          specialty.
        </p>
      </fieldset>
    </div>
  );
}

export function AdminDoctorCreateDialog({ open, onClose, onCreated }) {
  const titleId = useId();
  const descriptionId = useId();
  const firstFieldRef = useRef(null);
  const [values, setValues] = useState({
    fullName: "",
    email: "",
    password: "",
    designation: "",
    department: "",
  });
  const [specialties, setSpecialties] = useState({
    primary: "",
    additional: [],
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
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, saving]);

  if (!open) return null;

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    if (!specialties.primary) {
      setError("Choose a primary specialty for the new doctor.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const data = await createAdminDoctor({
        ...values,
        specialties: {
          primary: specialties.primary,
          additional: specialties.additional,
        },
      });
      onCreated(data?.doctor, data);
    } catch (requestError) {
      setError(getApiError(requestError, "Could not create the doctor account."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-users-modal-backdrop" role="presentation">
      <div
        className="admin-users-modal admin-users-modal--form admin-doctors-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <span className="admin-users-modal__icon" aria-hidden="true">
          <Stethoscope size={20} />
        </span>
        <h3 id={titleId}>Add doctor</h3>
        <p id={descriptionId}>
          The doctor account starts as pending verification. The doctor receives
          an email verification link and must verify it before signing in to the
          Doctor Portal. No password is shown or stored in plain text.
        </p>

        <form className="staff-form" onSubmit={handleSubmit}>
          <div className="admin-doctors-form-grid">
            <label className="staff-label" htmlFor="admin-doctor-full-name">
              Full name
              <input
                ref={firstFieldRef}
                id="admin-doctor-full-name"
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

            <label className="staff-label" htmlFor="admin-doctor-email">
              Email address
              <input
                id="admin-doctor-email"
                className="staff-input"
                type="email"
                value={values.email}
                onChange={update("email")}
                maxLength={254}
                autoComplete="email"
                required
              />
            </label>

            <label className="staff-label" htmlFor="admin-doctor-password">
              Initial password
              <input
                id="admin-doctor-password"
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

            <label className="staff-label" htmlFor="admin-doctor-designation">
              Designation
              <input
                id="admin-doctor-designation"
                className="staff-input"
                type="text"
                value={values.designation}
                onChange={update("designation")}
                maxLength={120}
                placeholder="For example, Consultant"
              />
            </label>

            <label className="staff-label" htmlFor="admin-doctor-department">
              Clinical department
              <select
                id="admin-doctor-department"
                className="staff-input"
                value={values.department}
                onChange={update("department")}
                required
              >
                <option value="">Select a department</option>
                {DOCTOR_DEPARTMENT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <SpecialtyPicker
            primary={specialties.primary}
            additional={specialties.additional}
            disabled={saving}
            onChange={setSpecialties}
          />

          <p className="staff-help">
            Share the initial password through a secure channel. The doctor can
            sign in only after verifying the email address.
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
              {saving ? "Creating..." : "Create doctor"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProfileFact({ label, children }) {
  return (
    <div className="staff-field">
      <span className="staff-field__label">{label}</span>
      <span className="staff-field__value">{children || "—"}</span>
    </div>
  );
}

export function AdminDoctorProfilePanel({
  doctorId,
  doctor,
  canEdit,
  onSaved,
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState(() => ({
    fullName: doctor?.fullName || "",
    designation: doctor?.professional?.designation || "",
    biography: doctor?.professional?.biography || "",
    department: doctor?.professional?.department || "",
    primary: doctor?.specialties?.primary || "",
    additional: Array.isArray(doctor?.specialties?.additional)
      ? [...doctor.specialties.additional]
      : [],
  }));

  const update = (field) => (event) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));

  const startEditing = () => {
    setError("");
    setNotice("");
    setDraft({
      fullName: doctor?.fullName || "",
      designation: doctor?.professional?.designation || "",
      biography: doctor?.professional?.biography || "",
      department: doctor?.professional?.department || "",
      primary: doctor?.specialties?.primary || "",
      additional: Array.isArray(doctor?.specialties?.additional)
        ? [...doctor.specialties.additional]
        : [],
    });
    setEditing(true);
  };

  const cancelEditing = () => {
    setError("");
    setEditing(false);
    setDraft({
      fullName: doctor?.fullName || "",
      designation: doctor?.professional?.designation || "",
      biography: doctor?.professional?.biography || "",
      department: doctor?.professional?.department || "",
      primary: doctor?.specialties?.primary || "",
      additional: Array.isArray(doctor?.specialties?.additional)
        ? [...doctor.specialties.additional]
        : [],
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    if (!draft.fullName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (!draft.primary) {
      setError("Choose a primary specialty.");
      return;
    }
    if (!draft.department) {
      setError("Choose a clinical department.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const data = await updateAdminDoctor(doctorId, {
        fullName: draft.fullName.trim(),
        professional: {
          designation: draft.designation.trim(),
          biography: draft.biography.trim(),
          department: draft.department,
        },
        specialties: {
          primary: draft.primary,
          additional: draft.additional,
        },
      });
      setNotice("Doctor details updated successfully.");
      setEditing(false);
      onSaved?.(data?.doctor);
    } catch (requestError) {
      setError(getApiError(requestError, "Could not update the doctor details."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Professional profile</h3>
          <p className="staff-panel__subtitle">
            Clinical profile, specialty and department. Authentication,
            permissions and clinical records are not editable here.
          </p>
        </div>
        {canEdit && !editing && (
          <button
            type="button"
            className="staff-button staff-button--secondary staff-button--small"
            onClick={startEditing}
          >
            <Edit3 size={14} aria-hidden="true" />
            Edit details
          </button>
        )}
      </div>

      <AdminUserNotice tone="success">{notice}</AdminUserNotice>
      <AdminUserNotice tone="error">{error}</AdminUserNotice>

      {editing ? (
        <form className="staff-form" onSubmit={handleSubmit}>
          <div className="admin-doctors-form-grid">
            <label className="staff-label" htmlFor="admin-doctor-edit-name">
              Full name
              <input
                id="admin-doctor-edit-name"
                className="staff-input"
                type="text"
                value={draft.fullName}
                onChange={update("fullName")}
                minLength={2}
                maxLength={100}
                required
              />
            </label>

            <label className="staff-label" htmlFor="admin-doctor-edit-designation">
              Designation
              <input
                id="admin-doctor-edit-designation"
                className="staff-input"
                type="text"
                value={draft.designation}
                onChange={update("designation")}
                maxLength={120}
              />
            </label>

            <label className="staff-label" htmlFor="admin-doctor-edit-department">
              Clinical department
              <select
                id="admin-doctor-edit-department"
                className="staff-input"
                value={draft.department}
                onChange={update("department")}
                required
              >
                <option value="">Select a department</option>
                {DOCTOR_DEPARTMENT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="staff-label" htmlFor="admin-doctor-edit-biography">
              Biography
              <textarea
                id="admin-doctor-edit-biography"
                className="staff-input admin-doctors-textarea"
                value={draft.biography}
                onChange={update("biography")}
                maxLength={2000}
                rows={4}
              />
            </label>
          </div>

          <SpecialtyPicker
            primary={draft.primary}
            additional={draft.additional}
            disabled={saving}
            onChange={({ primary, additional }) =>
              setDraft((current) => ({ ...current, primary, additional }))
            }
          />

          <div className="admin-doctors-form-actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={cancelEditing}
              disabled={saving}
            >
              <X size={14} aria-hidden="true" />
              Cancel
            </button>
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save details"}
            </button>
          </div>
        </form>
      ) : (
        <div className="staff-profile-grid">
          <ProfileFact label="Full name">{doctor?.fullName}</ProfileFact>
          <ProfileFact label="Professional title">
            {doctor?.professional?.designation}
          </ProfileFact>
          <ProfileFact label="Clinical department">
            {doctor?.professional?.department}
          </ProfileFact>
          <ProfileFact label="Primary specialty">
            {doctor?.specialties?.primary}
          </ProfileFact>
          <ProfileFact label="Additional specialties">
            {(doctor?.specialties?.additional || []).join(", ")}
          </ProfileFact>
          <ProfileFact label="Biography">
            {doctor?.professional?.biography}
          </ProfileFact>
        </div>
      )}
    </section>
  );
}

const feeDraft = (fees = []) =>
  (fees || []).map((fee) => ({
    type: fee.type,
    label: fee.label,
    amount: fee.amount === null || fee.amount === undefined ? "" : String(fee.amount),
    currency: fee.currency || "INR",
    configured: Boolean(fee.configured),
  }));

export function AdminDoctorFeesPanel({ doctorId, doctor, canEdit, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState(() => feeDraft(doctor?.consultationFees));

  const updateAmount = (type) => (event) =>
    setDraft((current) =>
      current.map((fee) =>
        fee.type === type ? { ...fee, amount: event.target.value } : fee
      )
    );

  const validate = () => {
    for (const fee of draft) {
      if (fee.amount === "") continue;
      const amount = Number(fee.amount);
      if (!Number.isFinite(amount)) return "Enter a valid fee amount.";
      if (amount < 0) return "Fee cannot be negative.";
      if (amount > MAX_FEE) return `Fee cannot exceed ${MAX_FEE.toLocaleString("en-IN")}.`;
      if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-8) {
        return "Fee can have at most two decimal places.";
      }
    }
    return "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError("");

    try {
      const data = await updateAdminDoctorFees(
        doctorId,
        draft.map((fee) => ({
          type: fee.type,
          amount: fee.amount === "" ? null : Number(fee.amount),
        }))
      );
      setNotice("Consultation fees updated. Historical invoices are unchanged.");
      setEditing(false);
      onSaved?.(data);
    } catch (requestError) {
      setError(getApiError(requestError, "Could not update consultation fees."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">Consultation fees</h3>
          <p className="staff-panel__subtitle">
            Fees are stored in INR on the doctor profile. Changing a fee never
            alters invoices, payments or refunds that already exist.
          </p>
        </div>
        {canEdit && !editing && (
          <button
            type="button"
            className="staff-button staff-button--secondary staff-button--small"
            onClick={() => {
              setError("");
              setNotice("");
              setDraft(feeDraft(doctor?.consultationFees));
              setEditing(true);
            }}
          >
            <IndianRupee size={14} aria-hidden="true" />
            Edit fees
          </button>
        )}
      </div>

      <AdminUserNotice tone="success">{notice}</AdminUserNotice>
      <AdminUserNotice tone="error">{error}</AdminUserNotice>

      {editing ? (
        <form className="staff-form" onSubmit={handleSubmit}>
          <div className="admin-doctors-fee-grid">
            {draft.map((fee) => (
              <label className="staff-label" key={fee.type} htmlFor={`fee-${fee.type}`}>
                {fee.label}
                <span className="admin-doctors-fee-input">
                  <span aria-hidden="true">₹</span>
                  <input
                    id={`fee-${fee.type}`}
                    className="staff-input"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max={MAX_FEE}
                    step="0.01"
                    value={fee.amount}
                    onChange={updateAmount(fee.type)}
                    placeholder="Not configured"
                  />
                </span>
              </label>
            ))}
          </div>
          <p className="staff-help">
            Leave a field empty to mark that consultation type as not configured.
          </p>

          <div className="admin-doctors-form-actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => {
                setDraft(feeDraft(doctor?.consultationFees));
                setEditing(false);
                setError("");
              }}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save fees"}
            </button>
          </div>
        </form>
      ) : (
        <div className="admin-doctors-fee-summary">
          {(doctor?.consultationFees || []).map((fee) => (
            <div className="admin-doctors-fee-card" key={fee.type}>
              <span>{fee.label}</span>
              <strong>
                {fee.configured ? formatMoney(fee.amount, fee.currency) : "Not configured"}
              </strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function AvailabilityIntervals({ intervals, emptyLabel }) {
  if (!intervals || intervals.length === 0) {
    return <span className="admin-doctors-muted">{emptyLabel}</span>;
  }

  return (
    <span>
      {intervals
        .map((interval) => `${interval.startTime}–${interval.endTime}`)
        .join(", ")}
    </span>
  );
}

export function AdminDoctorAvailabilityPanel({ doctorId, canView }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(canView);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!canView) return undefined;

    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await getAdminDoctorAvailability(doctorId);
        if (active) setData(response);
      } catch (requestError) {
        if (active) {
          setError(
            getApiError(requestError, "Could not load doctor availability.")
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
  }, [doctorId, canView, refreshKey]);

  const availability = data?.availability;
  const current = data?.current;
  const weeklySchedule = useMemo(
    () =>
      [...(availability?.weeklySchedule || [])].sort(
        (left, right) => left.dayOfWeek - right.dayOfWeek
      ),
    [availability]
  );

  if (!canView) return null;

  const activeLeaves = (availability?.leaves || []).filter(
    (leave) => leave.status === "active"
  );

  return (
    <section className="staff-panel">
      <div className="staff-panel__header">
        <div>
          <h3 className="staff-panel__title">
            <CalendarClock size={18} aria-hidden="true" /> Availability oversight
          </h3>
          <p className="staff-panel__subtitle">
            Read-only view. The Doctor Portal remains the source of truth for
            schedules, breaks, date overrides and leave.
          </p>
        </div>
        <button
          type="button"
          className="staff-button staff-button--ghost staff-button--small"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {loading ? (
        <AdminUserLoading label="Loading availability..." />
      ) : error ? (
        <AdminUserError message={error} />
      ) : !availability ? (
        <div className="admin-doctors-empty">
          <Clock3 size={20} aria-hidden="true" />
          <p>
            This doctor has not configured availability yet. No schedule is
            inferred or created by the administrator view.
          </p>
        </div>
      ) : (
        <div className="admin-doctors-availability">
          <div className="admin-doctors-availability__summary">
            <ProfileFact label="Time zone">{availability.timezone}</ProfileFact>
            <ProfileFact label="Slot duration">
              {availability.slotDurationMinutes} minutes
            </ProfileFact>
            <ProfileFact label="Accepting appointments">
              {availability.isAcceptingAppointments ? "Yes" : "No"}
            </ProfileFact>
            <ProfileFact label="Current status">
              {current?.statusLabel || current?.status || "Unknown"}
            </ProfileFact>
            <ProfileFact label="Last updated">
              {availability.updatedAt ? formatDateTime(availability.updatedAt) : null}
            </ProfileFact>
          </div>

          <h4 className="admin-doctors-subheading">Weekly schedule</h4>
          {weeklySchedule.length === 0 ? (
            <p className="admin-doctors-muted">No weekly schedule recorded.</p>
          ) : (
            <div className="admin-users-table-wrap">
              <table className="admin-users-table admin-doctors-schedule-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Available</th>
                    <th>Working hours</th>
                    <th>Breaks</th>
                  </tr>
                </thead>
                <tbody>
                  {weeklySchedule.map((entry) => (
                    <tr key={entry.dayOfWeek}>
                      <td>{WEEKDAY_LABELS[entry.dayOfWeek] || entry.dayOfWeek}</td>
                      <td>{entry.isAvailable ? "Yes" : "No"}</td>
                      <td>
                        <AvailabilityIntervals
                          intervals={entry.workingHours}
                          emptyLabel="No hours"
                        />
                      </td>
                      <td>
                        <AvailabilityIntervals
                          intervals={entry.breaks}
                          emptyLabel="No breaks"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 className="admin-doctors-subheading">Date-specific overrides</h4>
          {(availability.dateOverrides || []).length === 0 ? (
            <p className="admin-doctors-muted">No date overrides recorded.</p>
          ) : (
            <ul className="admin-doctors-list">
              {availability.dateOverrides.map((override) => (
                <li key={override.date}>
                  <strong>{formatDate(override.date)}</strong>
                  <span>
                    {override.isAvailable ? "Available" : "Unavailable"}
                    {override.reason ? ` · ${override.reason}` : ""}
                  </span>
                  <span className="admin-doctors-muted">
                    Hours:{" "}
                    {(override.workingHours || [])
                      .map((interval) => `${interval.startTime}–${interval.endTime}`)
                      .join(", ") || "None"}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h4 className="admin-doctors-subheading">Leave periods</h4>
          {activeLeaves.length === 0 ? (
            <p className="admin-doctors-muted">No active leave recorded.</p>
          ) : (
            <ul className="admin-doctors-list">
              {activeLeaves.map((leave) => (
                <li key={leave.id}>
                  <strong>
                    {formatDate(leave.startDate)} – {formatDate(leave.endDate)}
                  </strong>
                  <span>{leave.reason || "Leave"}</span>
                </li>
              ))}
            </ul>
          )}

          <p className="admin-doctors-help">
            <ShieldCheck size={15} aria-hidden="true" />
            Administrator schedule editing is intentionally unavailable. Ask the
            doctor to update availability in the Doctor Portal.
          </p>
        </div>
      )}
    </section>
  );
}

export function AdminDoctorManagementPanels({
  doctorId,
  doctor,
  canEditProfile,
  canEditFees,
  canViewAvailability,
  onDoctorUpdated,
}) {
  return (
    <div className="admin-doctors-management">
      <AdminDoctorProfilePanel
        doctorId={doctorId}
        doctor={doctor}
        canEdit={canEditProfile}
        onSaved={onDoctorUpdated}
      />
      <AdminDoctorFeesPanel
        doctorId={doctorId}
        doctor={doctor}
        canEdit={canEditFees}
        onSaved={onDoctorUpdated}
      />
      <AdminDoctorAvailabilityPanel
        doctorId={doctorId}
        canView={canViewAvailability}
      />

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Catalogue reference</h3>
            <p className="staff-panel__subtitle">
              Specialties and clinical departments are fixed administrator
              catalogues. They are separate from operational staff departments
              such as reception, nursing and laboratory.
            </p>
          </div>
          <CheckCircle2 size={18} aria-hidden="true" />
        </div>
        <div className="admin-doctors-catalogue">
          <div>
            <strong>Specialties</strong>
            <p>{DOCTOR_SPECIALTY_OPTIONS.map((option) => option.label).join(", ")}</p>
          </div>
          <div>
            <strong>Clinical departments</strong>
            <p>{DOCTOR_DEPARTMENT_OPTIONS.map((option) => option.label).join(", ")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}

export function AdminDoctorCreateButton({ onClick }) {
  return (
    <button
      type="button"
      className="staff-button staff-button--primary"
      onClick={onClick}
    >
      <Plus size={15} aria-hidden="true" />
      Add doctor
    </button>
  );
}
