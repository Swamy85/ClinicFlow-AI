import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, Globe2, RotateCcw, Save } from "lucide-react";

import { updateDoctorAvailability } from "../../../services/doctorProfileService";
import ConflictNotice from "./ConflictNotice";
import IntervalEditor from "./IntervalEditor";
import {
  WEEKDAYS,
  formatPeriods,
  getConflicts,
  getScheduleErrorMessage,
  toWeeklyDraft,
  toWeeklyPayload,
  validateWeeklyDraft,
} from "./scheduleUtils";

const snapshot = (timezone, draft) =>
  JSON.stringify({ timezone, weeklySchedule: toWeeklyPayload(draft) });

function WeeklyScheduleSection({
  availability,
  options,
  onSaved,
  onDirtyChange,
}) {
  const [draft, setDraft] = useState(() =>
    toWeeklyDraft(availability?.weeklySchedule)
  );
  const [timezone, setTimezone] = useState(availability?.timezone || "UTC");
  const [baseline, setBaseline] = useState(() =>
    snapshot(availability?.timezone || "UTC", toWeeklyDraft(availability?.weeklySchedule))
  );
  const [errorsByDay, setErrorsByDay] = useState({});
  const [formError, setFormError] = useState("");
  const [conflicts, setConflicts] = useState([]);
  const [conflictMessage, setConflictMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const isDirty = useMemo(
    () => snapshot(timezone, draft) !== baseline,
    [baseline, draft, timezone]
  );

  useEffect(() => {
    onDirtyChange("weekly", isDirty);
  }, [isDirty, onDirtyChange]);

  const updateDay = (index, patch) => {
    setDraft((current) =>
      current.map((day, currentIndex) =>
        currentIndex === index ? { ...day, ...patch } : day
      )
    );
    setSuccessMessage("");
  };

  const resetDraft = () => {
    const next = toWeeklyDraft(availability?.weeklySchedule);
    const nextTimezone = availability?.timezone || "UTC";
    setDraft(next);
    setTimezone(nextTimezone);
    setBaseline(snapshot(nextTimezone, next));
    setErrorsByDay({});
    setFormError("");
    setConflicts([]);
    setConflictMessage("");
    setSuccessMessage("");
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSuccessMessage("");
    setFormError("");
    setConflicts([]);
    setConflictMessage("");

    const errors = validateWeeklyDraft(draft);
    setErrorsByDay(errors);
    if (Object.keys(errors).length > 0) {
      setFormError("Fix the highlighted days before saving your weekly schedule.");
      return;
    }

    if (!timezone) {
      setFormError("Choose the time zone used for your working hours.");
      return;
    }

    setIsSaving(true);
    try {
      const data = await updateDoctorAvailability({
        timezone,
        weeklySchedule: toWeeklyPayload(draft),
      });
      onSaved(data);
      setBaseline(
        snapshot(
          data?.availability?.timezone || timezone,
          toWeeklyDraft(data?.availability?.weeklySchedule || draft)
        )
      );
      setSuccessMessage("Weekly schedule saved. New bookings will follow these hours.");
    } catch (error) {
      const errorConflicts = getConflicts(error);
      if (errorConflicts.length > 0) {
        setConflicts(errorConflicts);
        setConflictMessage(getScheduleErrorMessage(error));
      } else {
        setFormError(getScheduleErrorMessage(error));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const enabledDays = draft.filter((day) => day.isAvailable).length;
  const timezoneOptions = Array.from(
    new Set([timezone, ...(options?.timezones || [])].filter(Boolean))
  );

  return (
    <section className="doctor-schedule__card" aria-labelledby="weekly-schedule-title">
      <div className="doctor-schedule__card-heading">
        <span className="doctor-schedule__icon" aria-hidden="true">
          <Clock3 size={20} />
        </span>
        <div>
          <h2 id="weekly-schedule-title">Weekly schedule & working hours</h2>
          <p>
            Enable the days you work, then add one or more working sessions and
            breaks for each day.
          </p>
        </div>
        <span className="doctor-schedule__card-badge">
          {enabledDays} of 7 days enabled
        </span>
      </div>

      {successMessage && (
        <p className="doctor-schedule__success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          {successMessage}
        </p>
      )}

      {(formError || conflicts.length > 0) && (
        <div className="doctor-schedule__form-error" role="alert">
          {formError}
        </div>
      )}

      <ConflictNotice message={conflictMessage} conflicts={conflicts} />

      <div className="doctor-schedule__timezone">
        <Globe2 size={17} aria-hidden="true" />
        <label>
          <span>Schedule time zone</span>
          <select
            value={timezone}
            onChange={(event) => {
              setTimezone(event.target.value);
              setSuccessMessage("");
            }}
            disabled={isSaving}
          >
            {timezoneOptions.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>
        <p>
          Working hours, breaks, date overrides, and leave dates are interpreted in
          this time zone. Appointment slots are still stored in UTC.
        </p>
      </div>

      {enabledDays === 0 && (
        <div className="doctor-schedule__empty" role="status">
          <Clock3 size={20} aria-hidden="true" />
          <div>
            <strong>No working days are enabled yet.</strong>
            <p>
              This is an unconfigured schedule — no working hours are assumed. Turn
              on the days you work to start offering appointment slots.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} noValidate>
        <div className="doctor-schedule__week-grid">
          {WEEKDAYS.map(({ value, label }) => {
            const index = draft.findIndex((day) => day.dayOfWeek === value);
            const day = draft[index];
            const dayErrors = errorsByDay[index] || [];

            return (
              <article
                className={`doctor-schedule__day${day?.isAvailable ? " is-enabled" : ""}${
                  dayErrors.length ? " has-error" : ""
                }`}
                key={value}
              >
                <div className="doctor-schedule__day-heading">
                  <div>
                    <strong>{label}</strong>
                    <span>{day?.isAvailable ? "Working day" : "Non-working day"}</span>
                  </div>
                  <label className="doctor-schedule__switch">
                    <input
                      type="checkbox"
                      checked={Boolean(day?.isAvailable)}
                      onChange={(event) =>
                        updateDay(index, { isAvailable: event.target.checked })
                      }
                      disabled={isSaving}
                      aria-label={`Enable ${label}`}
                    />
                    <span className="doctor-schedule__switch-track" aria-hidden="true" />
                  </label>
                </div>

                {day?.isAvailable ? (
                  <div className="doctor-schedule__day-body">
                    <IntervalEditor
                      label="Working hours"
                      intervals={day.workingHours}
                      onChange={(workingHours) => updateDay(index, { workingHours })}
                      disabled={isSaving}
                    />
                    <IntervalEditor
                      label="Breaks"
                      intervals={day.breaks}
                      onChange={(breaks) => updateDay(index, { breaks })}
                      disabled={isSaving}
                      addLabel="Add break"
                      emptyLabel="No breaks added."
                    />
                    {day.workingHours.length > 0 && (
                      <p className="doctor-schedule__day-summary">
                        Hours: {formatPeriods(day.workingHours)}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="doctor-schedule__day-unavailable">
                    No slots will be offered on {label} while this day is disabled.
                  </p>
                )}

                {dayErrors.length > 0 && (
                  <ul className="doctor-schedule__day-errors">
                    {dayErrors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>

        <div className="doctor-schedule__actions">
          <button
            type="submit"
            className="doctor-schedule__button doctor-schedule__button--primary"
            disabled={isSaving || !isDirty}
          >
            <Save size={16} aria-hidden="true" />
            {isSaving ? "Saving schedule…" : "Save weekly schedule"}
          </button>
          <button
            type="button"
            className="doctor-schedule__button doctor-schedule__button--secondary"
            onClick={resetDraft}
            disabled={isSaving || !isDirty}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Reset changes
          </button>
          {isDirty && (
            <span className="doctor-schedule__dirty-hint">Unsaved changes</span>
          )}
        </div>
      </form>
    </section>
  );
}

export default WeeklyScheduleSection;
