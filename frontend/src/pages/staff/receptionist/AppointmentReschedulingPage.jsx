import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  Search,
} from "lucide-react";

import {
  getReceptionistDoctorAvailability,
  listReceptionistAppointments,
  rescheduleReceptionistAppointment,
} from "../../../services/receptionistService";
import {
  AppointmentStatusBadge,
  InlineNotice,
  ReceptionistEmpty,
  ReceptionistError,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import {
  dateInTimeZone,
  formatAppointmentTime,
  formatTimeOnly,
  patientDisplayName,
  readableDate,
  shiftDate,
} from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

function AppointmentReschedulingPage() {
  const [searchParams] = useSearchParams();
  const initialPatientId = searchParams.get("patientId") || "";

  const [query, setQuery] = useState(initialPatientId);
  const [submittedQuery, setSubmittedQuery] = useState(initialPatientId);
  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentsError, setAppointmentsError] = useState("");
  const [selected, setSelected] = useState(null);

  const [date, setDate] = useState("");
  const [availability, setAvailability] = useState(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [step, setStep] = useState("appointment");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    let isCurrent = true;
    // Reset request state when the search criteria changes before loading the next result set.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAppointmentsLoading(true);
    setAppointmentsError("");

    listReceptionistAppointments({
      view: "upcoming",
      q: submittedQuery,
      limit: 20,
    })
      .then((data) => {
        if (isCurrent) setAppointments(data.appointments || []);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setAppointmentsError(
            requestError.response?.data?.message ||
              "We couldn’t load appointments for rescheduling."
          );
        }
      })
      .finally(() => {
        if (isCurrent) setAppointmentsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [submittedQuery, refreshKey]);

  useEffect(() => {
    if (!selected) return undefined;
    let isCurrent = true;
    // Clear the previous slot selection while the new availability request is pending.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvailabilityLoading(true);
    setAvailabilityError("");
    setSelectedSlot(null);

    getReceptionistDoctorAvailability(selected.doctor.id, date)
      .then((data) => {
        if (isCurrent) setAvailability(data);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setAvailabilityError(
            requestError.response?.data?.message ||
              "We couldn’t load the doctor’s availability."
          );
          setAvailability(null);
        }
      })
      .finally(() => {
        if (isCurrent) setAvailabilityLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [selected, date, refreshKey]);

  const timezone =
    availability?.timezone || selected?.doctor?.timezone || "Asia/Kolkata";
  const today = dateInTimeZone(new Date(), timezone);
  const slots = availability?.slots || [];

  const selectAppointment = (appointment) => {
    setSelected(appointment);
    setDate(dateInTimeZone(new Date(), "Asia/Kolkata"));
    setStep("schedule");
    setActionError("");
    setSuccess(null);
  };

  const changeDate = (nextDate) => {
    if (!nextDate || nextDate < today) return;
    setDate(nextDate);
    setSelectedSlot(null);
    setActionError("");
  };

  const searchAppointments = (event) => {
    event.preventDefault();
    setSubmittedQuery(query.trim());
    setSelected(null);
    setStep("appointment");
  };

  const confirmReschedule = async () => {
    if (!selected || !selectedSlot || submitting) return;
    setSubmitting(true);
    setActionError("");
    try {
      const data = await rescheduleReceptionistAppointment(selected.id, {
        scheduledAt: selectedSlot.start,
      });
      setSuccess({
        ...data,
        previousScheduledAt: selected.scheduledAt,
        patient: selected.patient,
        doctor: selected.doctor,
      });
      setStep("success");
    } catch (error) {
      const status = error.response?.status;
      setActionError(
        error.response?.data?.message ||
          "We couldn’t reschedule this appointment. Please try again."
      );
      if (status === 409) {
        setSelectedSlot(null);
        setRefreshKey((value) => value + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "success" && success) {
    return (
      <div className="staff-page">
        <ReceptionistHeader
          eyebrow="Appointment rescheduling"
          title="Appointment rescheduled"
          subtitle="The original slot was released and the new slot was reserved by the existing rescheduling service."
        />
        <section className="staff-panel receptionist-success-panel">
          <span className="receptionist-success-panel__icon">
            <CheckCircle2 size={26} aria-hidden="true" />
          </span>
          <div>
            <h3>{patientDisplayName(success.patient)}</h3>
            <p>
              {success.doctor?.name ? `Dr. ${success.doctor.name}` : "Doctor"}
            </p>
            <dl className="receptionist-detail-grid">
              <div>
                <dt>Previous time</dt>
                <dd>
                  {formatAppointmentTime(
                    success.previousScheduledAt,
                    timezone
                  )}
                </dd>
              </div>
              <div>
                <dt>New time</dt>
                <dd>
                  {formatAppointmentTime(
                    success.appointment.scheduledAt,
                    success.timezone || timezone
                  )}
                </dd>
              </div>
              <div>
                <dt>Appointment identifier</dt>
                <dd><code className="receptionist-id">{success.appointment.id}</code></dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{success.appointment.status}</dd>
              </div>
            </dl>
            <div className="receptionist-actions">
              <Link
                className="staff-button staff-button--primary"
                to="/staff/receptionist/check-in"
              >
                Go to check-in
              </Link>
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => {
                  setSuccess(null);
                  setSelected(null);
                  setSelectedSlot(null);
                  setStep("appointment");
                  setRefreshKey((value) => value + 1);
                }}
              >
                Reschedule another
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Appointment rescheduling"
        title="Move an appointment"
        subtitle="Only upcoming pending or confirmed appointments can be rescheduled. Checked-in appointments must be removed from the queue first."
      >
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={appointmentsLoading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </ReceptionistHeader>

      {step === "appointment" && (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Find the appointment</h3>
              <p className="staff-panel__subtitle">
                Search upcoming appointments by patient name, phone, email or
                appointment identifier.
              </p>
            </div>
          </div>

          <form className="receptionist-searchbar" onSubmit={searchAppointments}>
            <label className="receptionist-field receptionist-field--grow">
              <span>Appointment search</span>
              <div className="receptionist-search-input">
                <Search size={17} aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Patient details or appointment ID"
                />
              </div>
            </label>
            <button type="submit" className="staff-button staff-button--primary">
              Search
            </button>
          </form>

          {appointmentsError && (
            <InlineNotice tone="error">{appointmentsError}</InlineNotice>
          )}

          {appointmentsLoading ? (
            <ReceptionistLoading label="Loading upcoming appointments…" />
          ) : appointments.length === 0 ? (
            <ReceptionistEmpty
              title="No reschedulable appointments"
              description="Only future pending or confirmed appointments appear here."
            />
          ) : (
            <ul className="receptionist-result-list">
              {appointments.map((appointment) => (
                <li key={appointment.id}>
                  <div className="receptionist-appointment-list__main">
                    <strong>{patientDisplayName(appointment.patient)}</strong>
                    <span>
                      {appointment.doctor?.name
                        ? `Dr. ${appointment.doctor.name}`
                        : "Doctor unavailable"}{" "}
                      ·{" "}
                      {formatAppointmentTime(appointment.scheduledAt, "Asia/Kolkata")}
                    </span>
                    <span className="receptionist-muted">
                      <code className="receptionist-id">{appointment.id}</code>
                    </span>
                  </div>
                  <div className="receptionist-row-actions">
                    <AppointmentStatusBadge status={appointment.status} />
                    <button
                      type="button"
                      className="staff-button staff-button--primary receptionist-button--small"
                      onClick={() => selectAppointment(appointment)}
                      disabled={Boolean(appointment.checkedInAt)}
                    >
                      <CalendarClock size={14} aria-hidden="true" />
                      Reschedule
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {step === "schedule" && selected && (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Choose the new time</h3>
              <p className="staff-panel__subtitle">
                {patientDisplayName(selected.patient)} ·{" "}
                {selected.doctor?.name ? `Dr. ${selected.doctor.name}` : "Doctor"}
              </p>
            </div>
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => {
                setSelected(null);
                setStep("appointment");
              }}
            >
              Change appointment
            </button>
          </div>

          <div className="receptionist-context-strip">
            Current appointment:{" "}
            <strong>{formatAppointmentTime(selected.scheduledAt, timezone)}</strong>
          </div>

          <div className="receptionist-datebar">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => changeDate(shiftDate(date, -1))}
              disabled={!date || date <= today}
            >
              <ChevronLeft size={18} />
            </button>
            <label>
              <span>New appointment date</span>
              <input
                type="date"
                value={date}
                min={today}
                onChange={(event) => changeDate(event.target.value)}
              />
            </label>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => changeDate(shiftDate(date, 1))}
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <p className="receptionist-meta-line">
            {date ? readableDate(date) : "Select a date"} · {timezone}
          </p>

          {availabilityLoading ? (
            <ReceptionistLoading label="Checking available times…" />
          ) : availabilityError ? (
            <ReceptionistError
              title="Availability unavailable"
              description={availabilityError}
              onRetry={() => setRefreshKey((value) => value + 1)}
            />
          ) : slots.length === 0 ? (
            <ReceptionistEmpty
              title="No available times"
              description="The doctor may be on leave, fully booked or not accepting appointments on this date."
            />
          ) : (
            <div className="receptionist-slot-grid" role="list" aria-label="Available new appointment times">
              {slots.map((slot) => (
                <button
                  key={slot.start}
                  type="button"
                  role="listitem"
                  className={`receptionist-slot${selectedSlot?.start === slot.start ? " is-selected" : ""}`}
                  onClick={() => {
                    setSelectedSlot(slot);
                    setActionError("");
                  }}
                >
                  <Clock3 size={14} aria-hidden="true" />
                  {formatTimeOnly(slot.start, timezone)}
                </button>
              ))}
            </div>
          )}

          {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}

          <div className="receptionist-actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setStep("appointment")}
            >
              Back
            </button>
            <button
              type="button"
              className="staff-button staff-button--primary"
              onClick={confirmReschedule}
              disabled={!selectedSlot || submitting}
            >
              <CalendarClock size={14} aria-hidden="true" />
              {submitting ? "Rescheduling…" : "Confirm reschedule"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default AppointmentReschedulingPage;
