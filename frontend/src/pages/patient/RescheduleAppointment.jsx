import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, RefreshCw, X } from "lucide-react";
import { Link } from "react-router-dom";

import api from "../../services/api";
import { rescheduleAppointment } from "../../services/appointmentService";

const dateInZone = (date, timeZone) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const shiftDate = (dateString, days) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const readableDate = (dateString) => new Intl.DateTimeFormat(undefined, {
  timeZone: "UTC",
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
}).format(new Date(`${dateString}T12:00:00.000Z`));

const formatInZone = (value, timeZone, options) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unavailable";
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone }).format(date);
};

function RescheduleAppointment({ appointment, onClose, onRescheduled }) {
  const [doctor, setDoctor] = useState(null);
  const [doctorError, setDoctorError] = useState("");
  const [date, setDate] = useState("");
  const [availability, setAvailability] = useState(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(null);
  const [requiresSignIn, setRequiresSignIn] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.get(`/doctors/${encodeURIComponent(appointment.doctor?.id)}`, {
      signal: controller.signal,
    }).then((response) => {
      const profile = response.data?.data?.doctor;
      if (!profile?.id) throw new Error("Doctor profile is unavailable.");
      setDoctor(profile);
      setDate(dateInZone(new Date(), profile.timezone || "Asia/Kolkata"));
    }).catch((requestError) => {
      if (!controller.signal.aborted) {
        setDoctorError(requestError.response?.data?.message || "We couldn't load the doctor's schedule.");
      }
    });
    return () => controller.abort();
  }, [appointment.doctor?.id]);

  useEffect(() => {
    if (!doctor || !date) return undefined;
    const controller = new AbortController();
    api.get(`/doctors/${encodeURIComponent(doctor.id)}/availability`, {
      params: { date, durationMinutes: appointment.durationMinutes },
      signal: controller.signal,
    }).then((response) => {
      const result = response.data?.data?.availability;
      if (!Array.isArray(result?.slots)) throw new Error("Invalid availability response");
      setAvailability(result);
    }).catch((requestError) => {
      if (!controller.signal.aborted) {
        setAvailabilityError(requestError.response?.data?.message || "We couldn't load available times.");
        setRequiresSignIn([401, 403].includes(requestError.response?.status));
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingAvailability(false);
    });
    return () => controller.abort();
  }, [doctor, date, refreshKey, appointment.durationMinutes]);

  const timezone = availability?.timezone || doctor?.timezone || "Asia/Kolkata";
  const duration = availability?.durationMinutes || appointment.durationMinutes;
  const today = date ? dateInZone(new Date(), timezone) : "";

  const changeDate = (nextDate) => {
    if (!nextDate || nextDate < today) return;
    setLoadingAvailability(true);
    setAvailabilityError("");
    setSelectedSlot(null);
    setError("");
    setRequiresSignIn(false);
    setSuccess(null);
    setDate(nextDate);
  };

  const submit = async () => {
    if (!selectedSlot || submitting) return;
    setSubmitting(true);
    setError("");
    setRequiresSignIn(false);
    try {
      const response = await rescheduleAppointment(appointment.id, {
        scheduledAt: selectedSlot.start,
      });
      const updatedAppointment = response.data?.appointment;
      if (!updatedAppointment?.id || !updatedAppointment.scheduledAt) {
        throw new Error("The reschedule response was incomplete.");
      }
      setSuccess({ appointment: updatedAppointment, timezone: response.data.timezone || timezone });
      setSelectedSlot(null);
      onRescheduled();
    } catch (requestError) {
      const statusCode = requestError.response?.status;
      if (statusCode === 409) {
        setError("That time is no longer available. We refreshed the schedule; choose another slot.");
        setSelectedSlot(null);
        setLoadingAvailability(true);
        setAvailabilityError("");
        setRefreshKey((key) => key + 1);
      } else if (statusCode === 401 || statusCode === 403) {
        setRequiresSignIn(true);
        setError("Your patient session has expired. Sign in again before rescheduling.");
      } else {
        setError(requestError.response?.data?.message || requestError.message || "We couldn't reschedule this appointment. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="patient-dashboard__reschedule" aria-label={`Reschedule appointment with ${appointment.doctor?.name || "your doctor"}`}>
      <div className="patient-dashboard__reschedule-heading">
        <div>
          <span className="patient-dashboard__card-eyebrow">RESCHEDULE VISIT</span>
          <h3>{success ? "Appointment updated" : "Choose a new appointment time"}</h3>
        </div>
        <button type="button" onClick={onClose} aria-label="Close reschedule panel" disabled={submitting}>
          <X size={18} />
        </button>
      </div>

      {success ? (
        <div className="patient-dashboard__reschedule-success" role="status">
          <CheckCircle2 size={23} aria-hidden="true" />
          <div>
            <strong>Rescheduled with Dr. {appointment.doctor?.name || "your doctor"}</strong>
            <p>{formatInZone(success.appointment.scheduledAt, success.timezone, { dateStyle: "full" })} at {formatInZone(success.appointment.scheduledAt, success.timezone, { hour: "numeric", minute: "2-digit" })} ({success.timezone})</p>
            <p>{success.appointment.durationMinutes} minutes · {success.appointment.status}</p>
            <button type="button" onClick={onClose}>Return to upcoming appointments</button>
          </div>
        </div>
      ) : (
        <>
          <div className="patient-dashboard__reschedule-current">
            <strong>Current appointment</strong>
            <span>{formatInZone(appointment.scheduledAt, timezone, { dateStyle: "medium", timeZone: timezone })} at {formatInZone(appointment.scheduledAt, timezone, { hour: "numeric", minute: "2-digit", timeZone: timezone })} ({timezone})</span>
            <small>{appointment.durationMinutes} minutes · {appointment.status}</small>
          </div>

          {doctorError && <p className="patient-dashboard__reschedule-error" role="alert">{doctorError}</p>}
          {!doctor && !doctorError && <p className="patient-dashboard__reschedule-state" role="status">Loading doctor schedule…</p>}

          {doctor && (
            <>
              <div className="patient-dashboard__reschedule-datebar">
                <button type="button" onClick={() => changeDate(shiftDate(date, -1))} disabled={!date || date <= today} aria-label="Previous day">‹</button>
                <label>
                  <span>Select date</span>
                  <input type="date" value={date} min={today} onChange={(event) => changeDate(event.target.value)} />
                </label>
                <button type="button" onClick={() => changeDate(shiftDate(date, 1))} disabled={!date} aria-label="Next day">›</button>
              </div>
              <p className="patient-dashboard__reschedule-meta"><CalendarDays size={15} /> {date && readableDate(date)} <span>·</span> <Clock3 size={15} /> {duration} minutes · {timezone}</p>

              {loadingAvailability && <p className="patient-dashboard__reschedule-state" role="status">Loading available times…</p>}
              {!loadingAvailability && availabilityError && (
                <div className="patient-dashboard__reschedule-error" role="alert">
                  <p>{availabilityError}</p>
                  {requiresSignIn && <Link to="/login?redirect=%2Fpatient%2Fdashboard">Sign in</Link>}
                  <button type="button" onClick={() => { setLoadingAvailability(true); setAvailabilityError(""); setRequiresSignIn(false); setRefreshKey((key) => key + 1); }}><RefreshCw size={15} /> Try again</button>
                </div>
              )}
              {!loadingAvailability && !availabilityError && availability?.slots?.length === 0 && (
                <p className="patient-dashboard__reschedule-state">No available times on this date. Choose another day.</p>
              )}
              {!loadingAvailability && !availabilityError && availability?.slots?.length > 0 && (
                <div className="patient-dashboard__reschedule-slots" aria-label={`Available times on ${date}`}>
                  {availability.slots.map((slot) => {
                    const time = slot.localStart?.split(" ").at(-1) || "Unavailable";
                    const active = selectedSlot?.start === slot.start;
                    return (
                      <button key={slot.start} type="button" className={active ? "is-selected" : ""} aria-pressed={active} onClick={() => { setSelectedSlot(slot); setError(""); }}>
                        <Clock3 size={14} /> {time}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedSlot && !error && (
                <div className="patient-dashboard__reschedule-review">
                  <strong>Review change</strong>
                  <span>Dr. {appointment.doctor?.name || "your doctor"}</span>
                  <span>{readableDate(date)} at {selectedSlot.localStart?.split(" ").at(-1)} ({timezone})</span>
                  <span>{duration} minutes · {appointment.type === "video" ? "Video consultation" : "In-person consultation"}</span>
                  <div>
                    <button type="button" onClick={submit} disabled={submitting}>{submitting ? "Rescheduling…" : "Confirm new time"}</button>
                    <button type="button" onClick={() => setSelectedSlot(null)} disabled={submitting}>Choose another slot</button>
                  </div>
                </div>
              )}
              {error && (
                <div className="patient-dashboard__reschedule-error" role="alert">
                  <p>{error}</p>
                  {requiresSignIn && <Link to="/login?redirect=%2Fpatient%2Fdashboard">Sign in</Link>}
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

export default RescheduleAppointment;
