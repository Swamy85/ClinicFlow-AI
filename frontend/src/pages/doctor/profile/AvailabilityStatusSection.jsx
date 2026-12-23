import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Pencil,
  RefreshCw,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";

import { updateDoctorAvailabilityStatus } from "../../../services/doctorProfileService";
import {
  formatDay,
  formatPeriods,
  getSaveErrorMessage,
} from "./profileUtils";

function AvailabilityStatusSection({
  availability,
  currentAvailability,
  isLoading,
  hasError,
  onRetry,
  onSaved,
  onDirtyChange,
}) {
  const baseline = useMemo(
    () => Boolean(availability?.isAcceptingAppointments),
    [availability]
  );
  const [accepting, setAccepting] = useState(baseline);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isDirty = isEditing && accepting !== baseline;

  useEffect(() => {
    onDirtyChange("availability", isDirty);
  }, [isDirty, onDirtyChange]);

  const beginEditing = () => {
    setAccepting(baseline);
    setSaveError("");
    setSuccessMessage("");
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setAccepting(baseline);
    setSaveError("");
    setIsEditing(false);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setSaveError("");
    setSuccessMessage("");

    try {
      const data = await updateDoctorAvailabilityStatus(accepting);
      onSaved(data);
      setIsEditing(false);
      setSuccessMessage("Appointment availability preference saved.");
    } catch (error) {
      setSaveError(getSaveErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const status = currentAvailability?.status || "not_configured";
  const statusClass = `doctor-profile__live-status status-${status.replaceAll("_", "-")}`;

  return (
    <section className="doctor-profile__card" aria-labelledby="doctor-availability-title">
      <div className="doctor-profile__card-heading">
        <span className="doctor-profile__icon" aria-hidden="true"><CalendarClock size={20} /></span>
        <div>
          <h2 id="doctor-availability-title">Availability status</h2>
          <p>Control new bookings and review your live working state.</p>
        </div>
        {!isEditing && !isLoading && !hasError && (
          <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={beginEditing}>
            <Pencil size={15} aria-hidden="true" />Edit
          </button>
        )}
      </div>

      {successMessage && (
        <p className="doctor-profile__success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />{successMessage}
        </p>
      )}

      {isLoading ? (
        <div className="doctor-profile__state" role="status">
          <span className="doctor-profile__spinner" aria-hidden="true" />
          Loading availability…
        </div>
      ) : hasError ? (
        <div className="doctor-profile__state doctor-profile__state--error" role="alert">
          <p>We couldn't load your availability.</p>
          <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={onRetry}>
            <RefreshCw size={15} aria-hidden="true" />Try again
          </button>
        </div>
      ) : (
        <>
          <div className="doctor-profile__availability-grid">
            <div className="doctor-profile__availability-panel">
              <span className="doctor-profile__label">Accepting new appointments</span>
              {isEditing ? (
                <form onSubmit={handleSave} noValidate>
                  <label className="doctor-profile__switch">
                    <input
                      type="checkbox"
                      checked={accepting}
                      onChange={(event) => {
                        setAccepting(event.target.checked);
                        setSaveError("");
                        setSuccessMessage("");
                      }}
                      disabled={isSaving}
                    />
                    <span className="doctor-profile__switch-track" aria-hidden="true" />
                    <span>{accepting ? "Accepting new appointments" : "Not accepting new appointments"}</span>
                  </label>

                  {saveError && <p className="doctor-profile__error" role="alert">{saveError}</p>}

                  <div className="doctor-profile__form-actions doctor-profile__form-actions--compact">
                    <button type="submit" className="doctor-profile__button doctor-profile__button--primary" disabled={isSaving}>
                      {isSaving ? "Saving…" : "Save status"}
                    </button>
                    <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={cancelEditing} disabled={isSaving}>
                      <X size={15} aria-hidden="true" />Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <strong className={`doctor-profile__acceptance${baseline ? " is-accepting" : ""}`}>
                    {baseline ? "Accepting new appointments" : "Not accepting new appointments"}
                  </strong>
                  <p className="doctor-profile__hint">
                    This preference controls whether new appointments can be booked.
                    It is separate from your live working status.
                  </p>
                </>
              )}
            </div>

            <div className="doctor-profile__availability-panel">
              <span className="doctor-profile__label">Live working status</span>
              <span className={statusClass}>{currentAvailability?.statusLabel || "Unavailable"}</span>
              {currentAvailability?.isOnLeave && currentAvailability?.leave && (
                <p className="doctor-profile__hint">
                  On leave from {currentAvailability.leave.startDate} to{" "}
                  {currentAvailability.leave.endDate}
                  {currentAvailability.leave.reason
                    ? ` · ${currentAvailability.leave.reason}`
                    : ""}
                  . New appointment slots are blocked for this period.
                </p>
              )}
              {currentAvailability?.hasSchedule ? (
                <>
                  <p className="doctor-profile__live-meta">
                    <Clock3 size={14} aria-hidden="true" />
                    {currentAvailability.localTime} · {currentAvailability.timezone}
                    {currentAvailability.source === "date_override" ? " · date override" : ""}
                  </p>
                  <p className="doctor-profile__hint">
                    Derived from your schedule for {formatDay(currentAvailability.dayOfWeek)}.
                    Working hours: {formatPeriods(currentAvailability.workingHours)}.
                    Breaks: {formatPeriods(currentAvailability.breaks)}.
                  </p>
                </>
              ) : (
                <p className="doctor-profile__hint">
                  No working hours are scheduled{currentAvailability?.status === "not_configured" ? " yet" : " for today"}.
                  Set your weekly working hours in <Link to="/doctor/schedule">My Schedule</Link> to enable a live working status.
                </p>
              )}
              <p className="doctor-profile__hint">
                Live status is informational and does not override the booking rules.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default AvailabilityStatusSection;
