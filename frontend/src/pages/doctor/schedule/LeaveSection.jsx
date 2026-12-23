import { useEffect, useMemo, useState } from "react";
import {
  CalendarX2,
  CheckCircle2,
  Pencil,
  Plane,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import {
  cancelDoctorLeave,
  createDoctorLeave,
  updateDoctorLeave,
} from "../../../services/doctorProfileService";
import ConflictNotice from "./ConflictNotice";
import {
  formatDate,
  getConflicts,
  getScheduleErrorMessage,
  leavePhase,
  leavePhaseLabel,
  localToday,
} from "./scheduleUtils";

const emptyForm = (today) => ({
  startDate: today,
  endDate: today,
  reason: "",
});

function LeaveSection({ availability, onSaved, onDirtyChange }) {
  const timezone = availability?.timezone || "UTC";
  const today = useMemo(() => localToday(timezone), [timezone]);
  const leaves = availability?.leaves || [];

  const [form, setForm] = useState(() => emptyForm(today));
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState("");
  const [conflicts, setConflicts] = useState([]);
  const [conflictMessage, setConflictMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingCancelId, setPendingCancelId] = useState(null);

  const isDirty = Boolean(
    editingId ||
      form.reason.trim() ||
      form.startDate !== today ||
      form.endDate !== today
  );

  useEffect(() => {
    onDirtyChange("leave", isDirty);
  }, [isDirty, onDirtyChange]);

  const activeLeaves = leaves
    .filter((leave) => leave.status === "active")
    .slice()
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const upcomingLeaves = activeLeaves.filter(
    (leave) => leavePhase(leave, today) !== "past"
  );
  const pastLeaves = leaves
    .filter(
      (leave) =>
        leave.status === "cancelled" || leavePhase(leave, today) === "past"
    )
    .slice()
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  const resetForm = () => {
    setForm(emptyForm(today));
    setEditingId(null);
    setFormError("");
    setConflicts([]);
    setConflictMessage("");
  };

  const beginEdit = (leave) => {
    setForm({
      startDate: leave.startDate,
      endDate: leave.endDate,
      reason: leave.reason || "",
    });
    setEditingId(leave.id);
    setFormError("");
    setConflicts([]);
    setConflictMessage("");
    setSuccessMessage("");
  };

  const validateForm = () => {
    if (!form.startDate || !form.endDate) {
      return "Choose both a leave start date and end date.";
    }
    if (form.endDate < form.startDate) {
      return "Leave end date cannot be earlier than the start date.";
    }
    if (!editingId && form.startDate < today) {
      return "Leave cannot start in the past.";
    }
    if (editingId && form.endDate < today) {
      return "Completed leave cannot be edited.";
    }
    return "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSuccessMessage("");
    setConflicts([]);
    setConflictMessage("");

    const validationError = validateForm();
    setFormError(validationError);
    if (validationError) return;

    setIsSubmitting(true);
    try {
      const payload = {
        startDate: form.startDate,
        endDate: form.endDate,
        reason: form.reason.trim(),
      };
      const data = editingId
        ? await updateDoctorLeave(editingId, payload)
        : await createDoctorLeave(payload);

      onSaved(data);
      setSuccessMessage(
        editingId ? "Leave updated successfully." : "Leave applied successfully."
      );
      resetForm();
    } catch (error) {
      const errorConflicts = getConflicts(error);
      if (errorConflicts.length > 0) {
        setConflicts(errorConflicts);
        setConflictMessage(getScheduleErrorMessage(error));
      } else {
        setFormError(getScheduleErrorMessage(error));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async (leave) => {
    const confirmed = window.confirm(
      `Withdraw leave from ${formatDate(leave.startDate)} to ${formatDate(
        leave.endDate
      )}? Existing appointments are not cancelled automatically.`
    );
    if (!confirmed) return;

    setSuccessMessage("");
    setConflicts([]);
    setConflictMessage("");
    setPendingCancelId(leave.id);

    try {
      const data = await cancelDoctorLeave(leave.id);
      onSaved(data);
      setSuccessMessage("Leave withdrawn. The record is kept in your history.");
    } catch (error) {
      setFormError(getScheduleErrorMessage(error));
    } finally {
      setPendingCancelId(null);
    }
  };

  const renderLeave = (leave) => {
    const phase = leavePhase(leave, today);
    const canChange = leave.status === "active" && phase !== "past";

    return (
      <li className="doctor-schedule__leave" key={leave.id}>
        <div className="doctor-schedule__leave-main">
          <div className="doctor-schedule__leave-date">
            <strong>{formatDate(leave.startDate)}</strong>
            {leave.endDate !== leave.startDate && (
              <span>to {formatDate(leave.endDate)}</span>
            )}
          </div>
          <span
            className={`doctor-schedule__pill leave-${phase}`}
          >
            {leavePhaseLabel(phase)}
          </span>
          {leave.reason && <p>{leave.reason}</p>}
          <small>Full-day leave · {timezone}</small>
        </div>
        {canChange && (
          <div className="doctor-schedule__leave-actions">
            <button
              type="button"
              className="doctor-schedule__icon-button"
              onClick={() => beginEdit(leave)}
              disabled={isSubmitting || pendingCancelId === leave.id}
              aria-label={`Edit leave starting ${leave.startDate}`}
            >
              <Pencil size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="doctor-schedule__button doctor-schedule__button--danger"
              onClick={() => handleCancel(leave)}
              disabled={isSubmitting || pendingCancelId === leave.id}
            >
              <Trash2 size={14} aria-hidden="true" />
              {pendingCancelId === leave.id ? "Withdrawing…" : "Withdraw"}
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <section className="doctor-schedule__card" aria-labelledby="leave-management-title">
      <div className="doctor-schedule__card-heading">
        <span className="doctor-schedule__icon" aria-hidden="true">
          <Plane size={20} />
        </span>
        <div>
          <h2 id="leave-management-title">Leave management</h2>
          <p>
            Leave is self-managed in ClinicFlow. Active full-day leave blocks new
            appointment slots in your configured time zone.
          </p>
        </div>
        <span className="doctor-schedule__card-badge">Self-managed · no approval step</span>
      </div>

      {successMessage && (
        <p className="doctor-schedule__success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          {successMessage}
        </p>
      )}

      {formError && (
        <div className="doctor-schedule__form-error" role="alert">
          {formError}
        </div>
      )}

      <ConflictNotice message={conflictMessage} conflicts={conflicts} />

      <form className="doctor-schedule__leave-form" onSubmit={handleSubmit} noValidate>
        <div className="doctor-schedule__leave-form-heading">
          <strong>{editingId ? "Edit leave" : "Apply for leave"}</strong>
          {editingId && (
            <button
              type="button"
              className="doctor-schedule__text-button"
              onClick={resetForm}
              disabled={isSubmitting}
            >
              <X size={14} aria-hidden="true" />
              Stop editing
            </button>
          )}
        </div>

        <div className="doctor-schedule__leave-form-grid">
          <label className="doctor-schedule__field">
            <span>Start date</span>
            <input
              type="date"
              value={form.startDate}
              min={editingId ? undefined : today}
              onChange={(event) => {
                const startDate = event.target.value;
                setForm((current) => ({
                  ...current,
                  startDate,
                  endDate:
                    !current.endDate || current.endDate < startDate
                      ? startDate
                      : current.endDate,
                }));
                setFormError("");
              }}
              disabled={isSubmitting}
            />
          </label>

          <label className="doctor-schedule__field">
            <span>End date</span>
            <input
              type="date"
              value={form.endDate}
              min={editingId ? today : form.startDate || today}
              onChange={(event) => {
                setForm((current) => ({ ...current, endDate: event.target.value }));
                setFormError("");
              }}
              disabled={isSubmitting}
            />
          </label>

          <label className="doctor-schedule__field doctor-schedule__field--wide">
            <span>Reason (optional)</span>
            <input
              type="text"
              value={form.reason}
              maxLength={300}
              placeholder="e.g. Annual leave, medical appointment"
              onChange={(event) => {
                setForm((current) => ({ ...current, reason: event.target.value }));
                setFormError("");
              }}
              disabled={isSubmitting}
            />
          </label>
        </div>

        <div className="doctor-schedule__actions doctor-schedule__actions--compact">
          <button
            type="submit"
            className="doctor-schedule__button doctor-schedule__button--primary"
            disabled={isSubmitting}
          >
            {editingId ? <Pencil size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            {isSubmitting
              ? "Saving leave…"
              : editingId
                ? "Save leave changes"
                : "Apply for leave"}
          </button>
          <button
            type="button"
            className="doctor-schedule__button doctor-schedule__button--secondary"
            onClick={() => {
              resetForm();
              setSuccessMessage("");
            }}
            disabled={isSubmitting}
          >
            Clear
          </button>
        </div>
      </form>

      <div className="doctor-schedule__leave-groups">
        <div>
          <h3>Upcoming & current leave</h3>
          {upcomingLeaves.length === 0 ? (
            <div className="doctor-schedule__empty doctor-schedule__empty--compact">
              <Plane size={18} aria-hidden="true" />
              <div>
                <strong>No upcoming leave.</strong>
                <p>New slots remain available on all working days.</p>
              </div>
            </div>
          ) : (
            <ul className="doctor-schedule__leave-list">
              {upcomingLeaves.map(renderLeave)}
            </ul>
          )}
        </div>

        <div>
          <h3>Leave history</h3>
          {pastLeaves.length === 0 ? (
            <div className="doctor-schedule__empty doctor-schedule__empty--compact">
              <CalendarX2 size={18} aria-hidden="true" />
              <div>
                <strong>No past leave records.</strong>
                <p>Completed and withdrawn leave will appear here.</p>
              </div>
            </div>
          ) : (
            <ul className="doctor-schedule__leave-list">
              {pastLeaves.map(renderLeave)}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export default LeaveSection;
