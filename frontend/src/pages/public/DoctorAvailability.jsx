import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, RefreshCw } from "lucide-react";
import api from "../../services/api";
import { bookAppointment } from "../../services/appointmentService";
import "./DoctorAvailability.css";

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
  // The selected value is a calendar date in the doctor's zone, not an instant.
  timeZone: "UTC",
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
}).format(new Date(`${dateString}T12:00:00.000Z`));

function DoctorAvailability({ doctor }) {
  const timezone = doctor.timezone || "Asia/Kolkata";
  const [date, setDate] = useState(() => dateInZone(new Date(), timezone));
  const [availability, setAvailability] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [appointmentType, setAppointmentType] = useState("in_person");
  const [reason, setReason] = useState("");
  const [bookingStatus, setBookingStatus] = useState("idle");
  const [bookingError, setBookingError] = useState("");
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const [bookedAppointment, setBookedAppointment] = useState(null);
  const [bookedSlot, setBookedSlot] = useState(null);
  const today = dateInZone(new Date(), timezone);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null;
      setLoading(true);
      setError(null);
      setSelectedSlot(null);
      return api.get(`/doctors/${doctor.id}/availability`, {
        params: { date },
        signal: controller.signal,
      });
    }).then((response) => {
      if (!response) return;
      const result = response.data?.data?.availability;
      if (!Array.isArray(result?.slots)) throw new Error("Invalid availability response");
      setAvailability(result);
    }).catch((requestError) => {
      if (!controller.signal.aborted) {
        console.error("Unable to load doctor availability", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setError(requestError);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [doctor.id, date, retry]);

  const changeDate = (nextDate) => {
    if (nextDate < today) return;
    setLoading(true);
    setAvailability(null);
    setError(null);
    setSelectedSlot(null);
    setBookingStatus("idle");
    setBookingError("");
    setRequiresSignIn(false);
    setBookedAppointment(null);
    setBookedSlot(null);
    setDate(nextDate);
  };

  const selectSlot = (slot) => {
    setSelectedSlot(slot);
    setBookingStatus("idle");
    setBookingError("");
    setRequiresSignIn(false);
    setBookedAppointment(null);
    setBookedSlot(null);
  };

  const submitBooking = async () => {
    if (!selectedSlot || bookingStatus === "submitting") return;

    setBookingStatus("submitting");
    setBookingError("");
    try {
      const response = await bookAppointment({
        doctorId: doctor.id,
        scheduledAt: selectedSlot.start,
        type: appointmentType,
        reason: reason.trim(),
      });
      const appointment = response.data?.appointment;
      if (!appointment?.id || !appointment.scheduledAt) {
        throw new Error("The booking response was incomplete.");
      }
      setBookedAppointment(appointment);
      setBookedSlot(selectedSlot);
      setBookingStatus("success");
      setSelectedSlot(null);
    } catch (requestError) {
      const statusCode = requestError.response?.status;
      const message = requestError.response?.data?.message;
      if (statusCode === 409) {
        setBookingError("That time is no longer available. We refreshed the schedule; please choose another slot.");
        setSelectedSlot(null);
        setBookingStatus("idle");
        setRetry((value) => value + 1);
      } else if (statusCode === 401 || statusCode === 403) {
        setBookingError("Your patient session has expired. Sign in again to continue booking.");
        setRequiresSignIn(true);
        setBookingStatus("error");
      } else {
        setBookingError(message || "We couldn't book this appointment. Please try again.");
        setRequiresSignIn(false);
        setBookingStatus("error");
      }
    }
  };

  const slots = availability?.slots || [];
  const duration = availability?.durationMinutes || doctor.slotDurationMinutes;
  const loginRequired = error?.response?.status === 401 || error?.response?.status === 403;

  return (
    <section className="doctor-availability" aria-labelledby="doctor-availability-title">
      <div className="doctor-availability-heading">
        <div>
          <span className="doctor-availability-kicker">APPOINTMENT AVAILABILITY</span>
          <h2 id="doctor-availability-title">Browse available times</h2>
          <p>Select a date to see this doctor’s available appointment times.</p>
        </div>
        <CalendarDays size={25} aria-hidden="true" />
      </div>

      <div className="doctor-availability-datebar">
        <button type="button" aria-label="Previous day" onClick={() => changeDate(shiftDate(date, -1))} disabled={date <= today}>
          <ChevronLeft size={19} />
        </button>
        <label className="doctor-availability-date-label">
          <span>Selected date</span>
          <input type="date" value={date} min={today} onChange={(event) => changeDate(event.target.value)} aria-label="Choose availability date" />
        </label>
        <button type="button" aria-label="Next day" onClick={() => changeDate(shiftDate(date, 1))}>
          <ChevronRight size={19} />
        </button>
      </div>

      <div className="doctor-availability-meta">
        <span>{readableDate(date)}</span>
        <span>{duration ? `${duration} minute appointments` : "Appointment duration set by doctor"}</span>
        <span>Times shown in {timezone}</span>
      </div>

      {loading && <div className="doctor-availability-state" role="status"><span className="doctor-availability-spinner" /><strong>Checking available times…</strong></div>}

      {!loading && error && (
        <div className="doctor-availability-state is-error" role="alert">
          <h3>{loginRequired ? "Sign in to view availability" : error.response?.status === 400 ? "Choose a valid date" : "Availability could not be loaded"}</h3>
          <p>{loginRequired ? "Availability is available to signed-in patients." : "We couldn’t retrieve appointment times for this date."}</p>
          {loginRequired
          ? <Link to={`/login?redirect=${encodeURIComponent(`/doctors/${doctor.id}`)}`}>Sign in as a patient</Link>
            : <button type="button" onClick={() => setRetry((value) => value + 1)}><RefreshCw size={16} /> Try again</button>}
        </div>
      )}

      {bookingError && <div className="doctor-booking-error" role="alert">{bookingError}{requiresSignIn && <> <Link to={`/login?redirect=${encodeURIComponent(`/doctors/${doctor.id}`)}`}>Sign in as a patient</Link></>}</div>}

      {!loading && !error && slots.length > 0 && (
        <>
          <div className="doctor-availability-result-heading"><h3>Available times</h3><span className="doctor-day-status is-available">{slots.length} available</span></div>
          <div className="doctor-slot-grid" aria-label={`Available appointment times for ${date}`}>
          {slots.map((slot) => {
              const time = slot.localStart?.split(" ").at(-1) || "Time unavailable";
              const active = selectedSlot?.start === slot.start;
              return <button key={slot.start} type="button" className={`doctor-slot${active ? " is-selected" : ""}`} aria-pressed={active} onClick={() => selectSlot(slot)}><Clock3 size={16} />{time}</button>;
            })}
          </div>
          {selectedSlot && !bookedAppointment && (
            <div className="doctor-booking-review" aria-labelledby="doctor-booking-review-title">
              <h3 id="doctor-booking-review-title">Review your appointment</h3>
              <dl>
                <div><dt>Doctor</dt><dd>{doctor.fullName}</dd></div>
                <div><dt>Date</dt><dd>{readableDate(date)}</dd></div>
                <div><dt>Time</dt><dd>{selectedSlot.localStart?.split(" ").at(-1)} ({timezone})</dd></div>
                <div><dt>Duration</dt><dd>{duration} minutes</dd></div>
              </dl>
              <label className="doctor-booking-field">
                <span>Appointment type</span>
                <select value={appointmentType} onChange={(event) => setAppointmentType(event.target.value)} disabled={bookingStatus === "submitting"}>
                  <option value="in_person">In-person consultation</option>
                  <option value="video">Video consultation</option>
                </select>
              </label>
              <label className="doctor-booking-field">
                <span>Reason for visit <small>(optional)</small></span>
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3} placeholder="Briefly describe what you would like help with" disabled={bookingStatus === "submitting"} />
              </label>
              <div className="doctor-booking-actions">
                <button type="button" className="doctor-booking-confirm" onClick={submitBooking} disabled={bookingStatus === "submitting" || doctor.acceptingAppointments === false}>
                  {bookingStatus === "submitting" ? "Booking appointment…" : "Confirm booking"}
                </button>
                <button type="button" className="doctor-booking-back" onClick={() => selectSlot(null)} disabled={bookingStatus === "submitting"}>Choose another time</button>
              </div>
            </div>
          )}
        </>
      )}

      {bookedAppointment && bookingStatus === "success" && (
        <div className="doctor-booking-success" role="status">
          <CheckCircle2 size={24} aria-hidden="true" />
          <div>
            <h3>Appointment booked</h3>
            <p>Your appointment with {doctor.fullName} is {bookedAppointment.status}. {readableDate(date)} at {bookedSlot?.localStart?.split(" ").at(-1)} ({timezone}), {bookedAppointment.durationMinutes} minutes.</p>
            <Link to="/patient/dashboard#patient-dashboard-upcoming-appointments">View upcoming appointments</Link>
          </div>
        </div>
      )}

      {!loading && !error && slots.length === 0 && (
        <div className="doctor-availability-state is-empty">
          <span className="doctor-day-status is-unavailable">No available times</span>
          <h3>{doctor.acceptingAppointments === false ? "This doctor is not accepting requests" : "No availability on this date"}</h3>
          <p>Choose another date to check the doctor’s schedule.</p>
        </div>
      )}
    </section>
  );
}

export default DoctorAvailability;
