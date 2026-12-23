import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, Save, ShieldCheck, ToggleLeft } from "lucide-react";

import {
  updateDoctorAvailability,
  updateDoctorAvailabilityStatus,
} from "../../../services/doctorProfileService";
import {
  DURATION_PRESETS,
  getScheduleErrorMessage,
} from "./scheduleUtils";

function PreferencesSection({
  availability,
  currentAvailability,
  options,
  onSaved,
  onDirtyChange,
}) {
  const baselineDuration = availability?.slotDurationMinutes || 30;
  const [duration, setDuration] = useState(String(baselineDuration));
  const [durationError, setDurationError] = useState("");
  const [durationSuccess, setDurationSuccess] = useState("");
  const [isSavingDuration, setIsSavingDuration] = useState(false);

  const [accepting, setAccepting] = useState(
    Boolean(availability?.isAcceptingAppointments)
  );
  const [isToggling, setIsToggling] = useState(false);
  const [toggleError, setToggleError] = useState("");
  const [toggleSuccess, setToggleSuccess] = useState("");

  const isDirty = useMemo(
    () => Number(duration) !== baselineDuration,
    [baselineDuration, duration]
  );

  useEffect(() => {
    onDirtyChange("preferences", isDirty);
  }, [isDirty, onDirtyChange]);

  const resetDuration = () => {
    setDuration(String(baselineDuration));
    setDurationError("");
    setDurationSuccess("");
  };

  const handleSaveDuration = async (event) => {
    event.preventDefault();
    const value = Number(duration);
    const minimum = options?.slotDuration?.min ?? 15;
    const maximum = options?.slotDuration?.max ?? 120;

    if (!Number.isInteger(value) || value < minimum || value > maximum) {
      setDurationError(
        `Choose a whole number between ${minimum} and ${maximum} minutes.`
      );
      return;
    }

    setDurationError("");
    setDurationSuccess("");
    setIsSavingDuration(true);

    try {
      const data = await updateDoctorAvailability({
        slotDurationMinutes: value,
      });
      onSaved(data);
      setDurationSuccess(
        "Default appointment duration saved. Existing appointments keep their stored duration."
      );
    } catch (error) {
      setDurationError(getScheduleErrorMessage(error));
    } finally {
      setIsSavingDuration(false);
    }
  };

  const handleToggle = async () => {
    const next = !accepting;

    if (!next) {
      const confirmed = window.confirm(
        "Stop accepting new appointments? Existing appointments will not be cancelled."
      );
      if (!confirmed) return;
    }

    setToggleError("");
    setToggleSuccess("");
    setIsToggling(true);

    try {
      const data = await updateDoctorAvailabilityStatus(next);
      onSaved(data);
      setAccepting(next);
      setToggleSuccess(
        next
          ? "You are now accepting new appointments."
          : "New bookings are disabled. Existing appointments are unchanged."
      );
    } catch (error) {
      setToggleError(getScheduleErrorMessage(error));
    } finally {
      setIsToggling(false);
    }
  };

  const status = currentAvailability?.status || "not_configured";
  const statusClass = `doctor-schedule__live-status status-${status.replaceAll("_", "-")}`;

  return (
    <div className="doctor-schedule__preferences">
      <section className="doctor-schedule__card" aria-labelledby="duration-title">
        <div className="doctor-schedule__card-heading">
          <span className="doctor-schedule__icon" aria-hidden="true">
            <Clock3 size={20} />
          </span>
          <div>
            <h2 id="duration-title">Appointment duration</h2>
            <p>
              The default length used when generating future appointment slots and
              when a new appointment is booked.
            </p>
          </div>
          <span className="doctor-schedule__card-badge">
            Current: {baselineDuration} minutes
          </span>
        </div>

        {durationSuccess && (
          <p className="doctor-schedule__success" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            {durationSuccess}
          </p>
        )}

        {durationError && (
          <div className="doctor-schedule__form-error" role="alert">
            {durationError}
          </div>
        )}

        <form onSubmit={handleSaveDuration} noValidate>
          <div className="doctor-schedule__preset-row">
            <span className="doctor-schedule__field-label">Quick presets</span>
            <div className="doctor-schedule__preset-list">
              {DURATION_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset}
                  className={`doctor-schedule__preset${
                    Number(duration) === preset ? " is-selected" : ""
                  }`}
                  onClick={() => {
                    setDuration(String(preset));
                    setDurationError("");
                    setDurationSuccess("");
                  }}
                  disabled={isSavingDuration}
                >
                  {preset} min
                </button>
              ))}
            </div>
          </div>

          <label className="doctor-schedule__field doctor-schedule__field--narrow">
            <span>Custom duration (minutes)</span>
            <input
              type="number"
              min={options?.slotDuration?.min ?? 15}
              max={options?.slotDuration?.max ?? 120}
              step="1"
              value={duration}
              onChange={(event) => {
                setDuration(event.target.value);
                setDurationError("");
                setDurationSuccess("");
              }}
              disabled={isSavingDuration}
            />
          </label>

          <p className="doctor-schedule__hint">
            Allowed range: {options?.slotDuration?.min ?? 15}–
            {options?.slotDuration?.max ?? 120} minutes. Existing appointments
            retain the duration stored when they were booked.
          </p>

          <div className="doctor-schedule__actions">
            <button
              type="submit"
              className="doctor-schedule__button doctor-schedule__button--primary"
              disabled={isSavingDuration || !isDirty}
            >
              <Save size={16} aria-hidden="true" />
              {isSavingDuration ? "Saving duration…" : "Save duration"}
            </button>
            <button
              type="button"
              className="doctor-schedule__button doctor-schedule__button--secondary"
              onClick={resetDuration}
              disabled={isSavingDuration || !isDirty}
            >
              Reset
            </button>
            {isDirty && (
              <span className="doctor-schedule__dirty-hint">Unsaved changes</span>
            )}
          </div>
        </form>
      </section>

      <section className="doctor-schedule__card" aria-labelledby="accepting-title">
        <div className="doctor-schedule__card-heading">
          <span className="doctor-schedule__icon" aria-hidden="true">
            <ToggleLeft size={20} />
          </span>
          <div>
            <h2 id="accepting-title">Accepting new appointments</h2>
            <p>
              Control whether patients can book new appointments. This is separate
              from your live working status.
            </p>
          </div>
          <span
            className={`doctor-schedule__pill${
              accepting ? " is-open" : " is-closed"
            }`}
          >
            {accepting ? "Accepting" : "Paused"}
          </span>
        </div>

        {toggleSuccess && (
          <p className="doctor-schedule__success" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            {toggleSuccess}
          </p>
        )}

        {toggleError && (
          <div className="doctor-schedule__form-error" role="alert">
            {toggleError}
          </div>
        )}

        <div className="doctor-schedule__toggle-panel">
          <label className="doctor-schedule__switch">
            <input
              type="checkbox"
              checked={accepting}
              onChange={handleToggle}
              disabled={isToggling}
            />
            <span className="doctor-schedule__switch-track" aria-hidden="true" />
            <span>
              {isToggling
                ? "Updating booking preference…"
                : accepting
                  ? "Accepting new appointments"
                  : "Not accepting new appointments"}
            </span>
          </label>
          <p className="doctor-schedule__hint">
            Disabling new bookings never cancels or changes existing appointments.
            The backend rejects new bookings while this setting is off.
          </p>
        </div>

        <div className="doctor-schedule__live-panel">
          <div>
            <span className="doctor-schedule__field-label">Live working status</span>
            <span className={statusClass}>
              {currentAvailability?.statusLabel || "Unavailable"}
            </span>
            {currentAvailability?.localTime && (
              <p className="doctor-schedule__hint">
                {currentAvailability.localTime} ·{" "}
                {currentAvailability.timezone}
                {currentAvailability.source === "date_override"
                  ? " · date override"
                  : ""}
              </p>
            )}
            {currentAvailability?.isOnLeave && currentAvailability?.leave && (
              <p className="doctor-schedule__hint">
                Leave: {currentAvailability.leave.startDate} to{" "}
                {currentAvailability.leave.endDate}
                {currentAvailability.leave.reason
                  ? ` · ${currentAvailability.leave.reason}`
                  : ""}
              </p>
            )}
          </div>
          <div>
            <span className="doctor-schedule__field-label">Booking preference</span>
            <strong className="doctor-schedule__acceptance">
              {accepting
                ? "New bookings allowed"
                : "New bookings blocked"}
            </strong>
            <p className="doctor-schedule__hint">
              Live status is informational. The backend booking rules enforce the
              booking preference, schedule, breaks, overrides, and leave.
            </p>
          </div>
        </div>

        <p className="doctor-schedule__hint doctor-schedule__hint--icon">
          <ShieldCheck size={15} aria-hidden="true" />
          Doctor-only setting. Updates are scoped to your authenticated account.
        </p>
      </section>
    </div>
  );
}

export default PreferencesSection;
