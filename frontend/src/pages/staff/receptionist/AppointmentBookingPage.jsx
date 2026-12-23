import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";

import {
  bookAppointmentForPatient,
  getPatientAdministrativeDetails,
  getReceptionistDoctorAvailability,
  listReceptionistDoctors,
  searchPatients,
} from "../../../services/receptionistService";
import {
  InlineNotice,
  ReceptionistEmpty,
  ReceptionistError,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import {
  dateInTimeZone,
  formatAppointmentTime,
  formatDuration,
  formatTimeOnly,
  patientDisplayName,
  readableDate,
  shiftDate,
} from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

function AppointmentBookingPage() {
  const [searchParams] = useSearchParams();
  const preselectedPatientId = searchParams.get("patientId");

  const [patientQuery, setPatientQuery] = useState("");
  const [patientResults, setPatientResults] = useState([]);
  const [patientSearching, setPatientSearching] = useState(false);
  const [patientSearchError, setPatientSearchError] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);

  const [doctorQuery, setDoctorQuery] = useState("");
  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState("");
  const [selectedDoctor, setSelectedDoctor] = useState(null);

  const [date, setDate] = useState("");
  const [availability, setAvailability] = useState(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [availabilityRefreshKey, setAvailabilityRefreshKey] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [appointmentType, setAppointmentType] = useState("in_person");
  const [reason, setReason] = useState("");

  const [step, setStep] = useState("patient");
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [booked, setBooked] = useState(null);

  useEffect(() => {
    if (!preselectedPatientId) return;
    getPatientAdministrativeDetails(preselectedPatientId)
      .then((data) => {
        setSelectedPatient(data.patient);
        setStep("doctor");
      })
      .catch(() => {
        setPatientSearchError("We couldn’t load the selected patient.");
      });
  }, [preselectedPatientId]);

  useEffect(() => {
    let isCurrent = true;
    // Reset request state when the search criteria changes before loading the next result set.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDoctorsLoading(true);
    setDoctorsError("");

    listReceptionistDoctors({ search: doctorQuery, limit: 12 })
      .then((data) => {
        if (isCurrent) setDoctors(data.doctors || []);
      })
      .catch(() => {
        if (isCurrent) {
          setDoctorsError("We couldn’t load the doctor directory.");
        }
      })
      .finally(() => {
        if (isCurrent) setDoctorsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [doctorQuery]);

  useEffect(() => {
    if (!selectedDoctor) return undefined;
    let isCurrent = true;
    // Clear the previous slot selection while the new availability request is pending.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvailabilityLoading(true);
    setAvailabilityError("");
    setSelectedSlot(null);

    getReceptionistDoctorAvailability(selectedDoctor.id, date)
      .then((data) => {
        if (isCurrent) setAvailability(data);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setAvailabilityError(
            requestError.response?.data?.message ||
              "We couldn’t load available times."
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
  }, [selectedDoctor, date, availabilityRefreshKey]);

  const timezone = availability?.timezone || selectedDoctor?.timezone || "Asia/Kolkata";
  const today = dateInTimeZone(new Date(), timezone);
  const slots = availability?.slots || [];

  const searchPatient = async (event) => {
    event.preventDefault();
    const trimmed = patientQuery.trim();
    if (trimmed.length < 2) {
      setPatientSearchError("Enter at least 2 characters to search.");
      return;
    }
    setPatientSearching(true);
    setPatientSearchError("");
    try {
      const data = await searchPatients({ q: trimmed, limit: 8 });
      setPatientResults(data.patients || []);
    } catch (error) {
      setPatientSearchError(
        error.response?.data?.message || "Patient search failed."
      );
    } finally {
      setPatientSearching(false);
    }
  };

  const choosePatient = (patient) => {
    setSelectedPatient(patient);
    setPatientResults([]);
    setPatientQuery(patient.fullName);
    setStep("doctor");
  };

  const chooseDoctor = (doctor) => {
    setSelectedDoctor(doctor);
    const zone = doctor.timezone || "Asia/Kolkata";
    setDate(dateInTimeZone(new Date(), zone));
    setAvailability(null);
    setSelectedSlot(null);
    setBookingError("");
    setStep("schedule");
  };

  const changeDate = (nextDate) => {
    if (!nextDate || nextDate < today) return;
    setDate(nextDate);
    setSelectedSlot(null);
    setBookingError("");
  };

  const review = () => {
    if (!selectedSlot) {
      setBookingError("Select an available time slot.");
      return;
    }
    setBookingError("");
    setStep("review");
  };

  const confirmBooking = async () => {
    if (!selectedPatient || !selectedDoctor || !selectedSlot || submitting) return;
    setSubmitting(true);
    setBookingError("");
    try {
      const data = await bookAppointmentForPatient({
        patientId: selectedPatient.id,
        doctorId: selectedDoctor.id,
        scheduledAt: selectedSlot.start,
        type: appointmentType,
        reason: reason.trim(),
      });
      setBooked({
        ...data.appointment,
        timezone: availability?.timezone || selectedDoctor.timezone,
      });
      setStep("success");
    } catch (error) {
      const status = error.response?.status;
      setBookingError(
        error.response?.data?.message ||
          "We couldn’t book this appointment. Please try again."
      );
      if (status === 409) {
        setSelectedSlot(null);
        setStep("schedule");
        setAvailabilityRefreshKey((value) => value + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "success" && booked) {
    return (
      <div className="staff-page">
        <ReceptionistHeader
          eyebrow="Appointment booking"
          title="Appointment booked"
          subtitle="The appointment was created through the existing booking engine."
        />
        <section className="staff-panel receptionist-success-panel">
          <span className="receptionist-success-panel__icon">
            <CheckCircle2 size={26} aria-hidden="true" />
          </span>
          <div>
            <h3>{patientDisplayName(booked.patient) || selectedPatient?.fullName}</h3>
            <p>
              {booked.doctor?.name ? `Dr. ${booked.doctor.name}` : selectedDoctor?.fullName}
            </p>
            <dl className="receptionist-detail-grid">
              <div>
                <dt>Date and time</dt>
                <dd>
                  {formatAppointmentTime(
                    booked.scheduledAt,
                    booked.timezone || timezone
                  )}
                </dd>
              </div>
              <div>
                <dt>Appointment identifier</dt>
                <dd><code className="receptionist-id">{booked.id}</code></dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{booked.status}</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{formatDuration(booked.durationMinutes)}</dd>
              </div>
            </dl>
            <div className="receptionist-actions">
              <Link
                className="staff-button staff-button--primary"
                to={`/staff/receptionist/patients/${selectedPatient.id}`}
              >
                Open patient profile
              </Link>
              <Link
                className="staff-button staff-button--secondary"
                to="/staff/receptionist/check-in"
              >
                Go to check-in
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Appointment booking"
        title="Book on behalf of a patient"
        subtitle="Find the patient, choose a doctor and reserve an available slot. Availability is always recalculated by the server."
      />

      <ol className="receptionist-steps" aria-label="Booking progress">
        {[
          ["patient", "Patient"],
          ["doctor", "Doctor"],
          ["schedule", "Date and time"],
          ["review", "Review"],
        ].map(([key, label], index) => (
          <li
            key={key}
            className={
              step === key
                ? "is-current"
                : ["patient", "doctor", "schedule", "review"].indexOf(step) > index
                  ? "is-complete"
                  : ""
            }
          >
            <span>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {step === "patient" && (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Find the patient</h3>
              <p className="staff-panel__subtitle">
                Search by name, phone, email or patient identifier.
              </p>
            </div>
            <Link
              className="staff-panel__link"
              to="/staff/receptionist/patients/new"
            >
              Register new patient
            </Link>
          </div>

          {selectedPatient && (
            <div className="receptionist-selected-card">
              <span className="receptionist-avatar">
                {selectedPatient.fullName?.charAt(0) || "P"}
              </span>
              <div>
                <strong>{selectedPatient.fullName}</strong>
                <span>{selectedPatient.email}</span>
                <span>{selectedPatient.phone || "No phone on record"}</span>
              </div>
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={() => setStep("doctor")}
              >
                Continue
              </button>
            </div>
          )}

          <form className="receptionist-searchbar" onSubmit={searchPatient}>
            <label className="receptionist-field receptionist-field--grow">
              <span>Patient search</span>
              <div className="receptionist-search-input">
                <Search size={17} aria-hidden="true" />
                <input
                  value={patientQuery}
                  onChange={(event) => setPatientQuery(event.target.value)}
                  placeholder="Name, phone, email or patient ID"
                />
              </div>
            </label>
            <button type="submit" className="staff-button staff-button--secondary">
              Search
            </button>
          </form>

          {patientSearchError && (
            <InlineNotice tone="error">{patientSearchError}</InlineNotice>
          )}

          {patientSearching ? (
            <ReceptionistLoading label="Searching patients…" />
          ) : patientResults.length > 0 ? (
            <ul className="receptionist-result-list">
              {patientResults.map((patient) => (
                <li key={patient.id}>
                  <div className="receptionist-person">
                    <span className="receptionist-avatar">
                      {patient.fullName?.charAt(0) || "P"}
                    </span>
                    <div>
                      <strong>{patient.fullName}</strong>
                      <small>
                        {patient.email} · {patient.phone || "No phone"}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="staff-button staff-button--primary"
                    onClick={() => choosePatient(patient)}
                  >
                    Select patient
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ReceptionistEmpty
              title="Search for the patient"
              description="Booking is only available for existing patient accounts."
            />
          )}
        </section>
      )}

      {step === "doctor" && (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Choose a doctor</h3>
              <p className="staff-panel__subtitle">
                Showing administrative doctor details and live acceptance status.
              </p>
            </div>
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setStep("patient")}
            >
              Change patient
            </button>
          </div>

          {selectedPatient && (
            <div className="receptionist-context-strip">
              <UserRound size={15} aria-hidden="true" />
              Booking for <strong>{selectedPatient.fullName}</strong>
            </div>
          )}

          <div className="receptionist-searchbar">
            <label className="receptionist-field receptionist-field--grow">
              <span>Doctor search</span>
              <div className="receptionist-search-input">
                <Search size={17} aria-hidden="true" />
                <input
                  value={doctorQuery}
                  onChange={(event) => setDoctorQuery(event.target.value)}
                  placeholder="Search doctors by name"
                />
              </div>
            </label>
          </div>

          {doctorsError && <InlineNotice tone="error">{doctorsError}</InlineNotice>}

          {doctorsLoading ? (
            <ReceptionistLoading label="Loading doctors…" />
          ) : doctors.length === 0 ? (
            <ReceptionistEmpty
              title="No doctors found"
              description="Try a different doctor name."
            />
          ) : (
            <div className="receptionist-doctor-grid">
              {doctors.map((doctor) => (
                <article className="receptionist-doctor-card" key={doctor.id}>
                  <div className="receptionist-doctor-card__head">
                    <span className="receptionist-avatar">
                      {doctor.fullName?.charAt(0) || "D"}
                    </span>
                    <div>
                      <strong>Dr. {doctor.fullName}</strong>
                      <span>{doctor.designation || "Doctor"}</span>
                    </div>
                  </div>
                  <dl>
                    <div>
                      <dt>Department</dt>
                      <dd>{doctor.department || "Not specified"}</dd>
                    </div>
                    <div>
                      <dt>Specialty</dt>
                      <dd>{doctor.specialty || "Not specified"}</dd>
                    </div>
                    <div>
                      <dt>Consultation fee</dt>
                      <dd>
                        {doctor.consultationFees?.length
                          ? doctor.consultationFees
                              .map((fee) =>
                                fee.amount === null
                                  ? "Not set"
                                  : `${fee.currency || ""} ${fee.amount}`.trim()
                              )
                              .join(" · ")
                          : "Not set"}
                      </dd>
                    </div>
                    <div>
                      <dt>Accepting appointments</dt>
                      <dd>
                        {doctor.acceptingAppointments === false
                          ? "No"
                          : doctor.acceptingAppointments === true
                            ? "Yes"
                            : "Not configured"}
                      </dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    className="staff-button staff-button--primary"
                    onClick={() => chooseDoctor(doctor)}
                    disabled={doctor.acceptingAppointments === false}
                  >
                    Select doctor
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {step === "schedule" && selectedDoctor && (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">
                Choose a date and time
              </h3>
              <p className="staff-panel__subtitle">
                Dr. {selectedDoctor.fullName} · {timezone}
              </p>
            </div>
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setStep("doctor")}
            >
              Change doctor
            </button>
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
              <span>Appointment date</span>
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
            {date ? readableDate(date) : "Select a date"} ·{" "}
            {formatDuration(availability?.durationMinutes || selectedDoctor.slotDurationMinutes)} appointments
          </p>

          {availabilityLoading ? (
            <ReceptionistLoading label="Checking available times…" />
          ) : availabilityError ? (
            <ReceptionistError
              title="Availability unavailable"
              description={availabilityError}
              onRetry={() => setAvailabilityRefreshKey((value) => value + 1)}
            />
          ) : slots.length === 0 ? (
            <ReceptionistEmpty
              title="No available times"
              description="The doctor may be on leave, outside working hours, fully booked, or not accepting appointments."
            />
          ) : (
            <div className="receptionist-slot-grid" role="list" aria-label="Available appointment times">
              {slots.map((slot) => (
                <button
                  key={slot.start}
                  type="button"
                  role="listitem"
                  className={`receptionist-slot${selectedSlot?.start === slot.start ? " is-selected" : ""}`}
                  onClick={() => {
                    setSelectedSlot(slot);
                    setBookingError("");
                  }}
                >
                  <Clock3 size={14} aria-hidden="true" />
                  {formatTimeOnly(slot.start, timezone)}
                </button>
              ))}
            </div>
          )}

          <div className="receptionist-form-grid receptionist-form-grid--booking">
            <label className="receptionist-field">
              <span>Appointment type</span>
              <select
                value={appointmentType}
                onChange={(event) => setAppointmentType(event.target.value)}
              >
                <option value="in_person">In person</option>
                <option value="video">Video</option>
              </select>
            </label>
            <label className="receptionist-field">
              <span>Reason for visit (optional)</span>
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                placeholder="Administrative note"
              />
            </label>
          </div>

          {bookingError && <InlineNotice tone="error">{bookingError}</InlineNotice>}

          <div className="receptionist-actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setStep("doctor")}
            >
              Back
            </button>
            <button
              type="button"
              className="staff-button staff-button--primary"
              onClick={review}
              disabled={!selectedSlot}
            >
              Review booking
            </button>
          </div>
        </section>
      )}

      {step === "review" && selectedPatient && selectedDoctor && selectedSlot && (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Review booking</h3>
              <p className="staff-panel__subtitle">
                Confirm the details before creating the appointment.
              </p>
            </div>
          </div>

          <dl className="receptionist-detail-grid receptionist-detail-grid--review">
            <div>
              <dt>Patient</dt>
              <dd>{selectedPatient.fullName}</dd>
            </div>
            <div>
              <dt>Doctor</dt>
              <dd>Dr. {selectedDoctor.fullName}</dd>
            </div>
            <div>
              <dt>Date and time</dt>
              <dd>{formatAppointmentTime(selectedSlot.start, timezone)}</dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{appointmentType === "video" ? "Video" : "In person"}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{formatDuration(availability?.durationMinutes || selectedDoctor.slotDurationMinutes)}</dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{reason.trim() || "Not provided"}</dd>
            </div>
          </dl>

          {bookingError && <InlineNotice tone="error">{bookingError}</InlineNotice>}

          <div className="receptionist-actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setStep("schedule")}
              disabled={submitting}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Choose another time
            </button>
            <button
              type="button"
              className="staff-button staff-button--primary"
              onClick={confirmBooking}
              disabled={submitting}
            >
              <CalendarCheck size={14} aria-hidden="true" />
              {submitting ? "Booking…" : "Confirm booking"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default AppointmentBookingPage;
