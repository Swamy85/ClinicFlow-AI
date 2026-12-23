import { useState } from "react";
import { CheckCircle2, X } from "lucide-react";

import { cancelAppointment } from "../../services/appointmentService";

const formatDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    timeZone: timezone,
    dateStyle: "full",
  }).format(date);
  const timeLabel = new Intl.DateTimeFormat(undefined, {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return { dateLabel, timeLabel, timezone };
};

function CancelAppointment({ appointment, onClose, onCancelled }) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const dateTime = formatDateTime(appointment.scheduledAt);

  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await cancelAppointment(appointment.id, reason.trim());
      if (response.data?.appointment?.status !== "cancelled") {
        throw new Error("The cancellation response was incomplete.");
      }
      setSuccess(true);
      onCancelled();
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || "We couldn't cancel this appointment. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="patient-dashboard__cancel" aria-label="Confirm appointment cancellation">
      <div className="patient-dashboard__cancel-heading">
        <div>
          <span className="patient-dashboard__card-eyebrow">CANCEL VISIT</span>
          <h3>{success ? "Appointment cancelled" : "Confirm cancellation"}</h3>
        </div>
        <button type="button" onClick={onClose} aria-label="Close cancellation panel" disabled={submitting}>
          <X size={18} />
        </button>
      </div>
      {success ? (
        <div className="patient-dashboard__cancel-success" role="status">
          <CheckCircle2 size={21} aria-hidden="true" />
          <span>Your appointment with Dr. {appointment.doctor?.name || "your doctor"} has been cancelled.</span>
          <button type="button" onClick={onClose}>Done</button>
        </div>
      ) : (
        <>
          <div className="patient-dashboard__cancel-details">
            <strong>Dr. {appointment.doctor?.name || "Doctor details unavailable"}</strong>
            <span>{dateTime.dateLabel} at {dateTime.timeLabel}</span>
            <small>{dateTime.timezone} · {appointment.durationMinutes} minutes</small>
          </div>
          <label className="patient-dashboard__cancel-reason">
            <span>Reason (optional)</span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} rows={3} disabled={submitting} placeholder="Share a reason if you'd like" />
            <small>{reason.length}/300</small>
          </label>
          {error && <p className="patient-dashboard__cancel-error" role="alert">{error}</p>}
          <p className="patient-dashboard__cancel-note">This action will cancel the appointment. You can book another time later.</p>
          <div className="patient-dashboard__cancel-actions">
            <button type="button" onClick={onClose} disabled={submitting}>Keep appointment</button>
            <button type="button" onClick={submit} disabled={submitting || reason.length > 300}>{submitting ? "Cancelling…" : "Confirm cancellation"}</button>
          </div>
        </>
      )}
    </section>
  );
}

export default CancelAppointment;
