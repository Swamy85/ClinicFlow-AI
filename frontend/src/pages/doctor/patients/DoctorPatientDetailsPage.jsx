import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  History,
  Mail,
  Phone,
  Pill,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { getDoctorPatientDetails } from "../../../services/doctorPatientService";
import { getActionError } from "../appointments/appointmentUtils";
import {
  accountStatusClass,
  accountStatusLabel,
  appointmentStatusClass,
  appointmentStatusLabel,
  formatAge,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatReference,
  prescriptionStatusClass,
  prescriptionStatusLabel,
} from "../shared/doctorDisplayUtils";
import "./DoctorPatientsPage.css";
import "./DoctorPatientDetailsPage.css";

const CONSULTATION_ELIGIBLE_STATUSES = ["pending", "confirmed", "completed"];

const Stat = ({ label, value, Icon }) => (
  <div className="doctor-patient-details__stat">
    <span className="doctor-patient-details__stat-icon">
      <Icon size={17} aria-hidden="true" />
    </span>
    <div>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  </div>
);

const EmptyBlock = ({ children }) => (
  <p className="doctor-patient-details__empty">{children}</p>
);

function DoctorPatientDetailsPage() {
  const { patientId } = useParams();
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    getDoctorPatientDetails(patientId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!data?.patient) throw new Error("The patient response was incomplete.");
        setDetails(data);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          getActionError(
            requestError,
            "We couldn't load this patient. Please try again."
          )
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [patientId, refreshKey]);

  const retry = () => {
    setLoading(true);
    setError("");
    setRefreshKey((key) => key + 1);
  };

  if (loading) {
    return (
      <main className="doctor-patient-details" aria-labelledby="doctor-patient-title">
        <BackLink />
        <h2 id="doctor-patient-title" className="doctor-patient-details__sr-only">
          Patient details
        </h2>
        <section className="doctor-patient-details__state" role="status">
          <span className="doctor-patient-details__spinner" aria-hidden="true" />
          <p>Loading patient details…</p>
        </section>
      </main>
    );
  }

  if (error || !details) {
    return (
      <main className="doctor-patient-details" aria-labelledby="doctor-patient-title">
        <BackLink />
        <h2 id="doctor-patient-title" className="doctor-patient-details__sr-only">
          Patient details
        </h2>
        <section className="doctor-patient-details__state is-error" role="alert">
          <AlertCircle size={26} aria-hidden="true" />
          <h3>Patient not available</h3>
          <p>{error || "This patient is not connected to your appointments."}</p>
          <div className="doctor-patient-details__button-row">
            <button
              type="button"
              className="doctor-patient-details__button is-primary"
              onClick={retry}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
            <Link className="doctor-patient-details__button is-secondary" to="/doctor/patients">
              Back to patients
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const {
    patient,
    summary,
    upcomingAppointments,
    appointmentHistory,
    consultations,
    prescriptions,
    medicalHistory,
    conditions,
    allergies,
  } = details;

  return (
    <main className="doctor-patient-details" aria-labelledby="doctor-patient-title">
      <BackLink />

      <header className="doctor-patient-details__intro">
        <div>
          <span className="doctor-patient-details__eyebrow">PATIENT PROFILE</span>
          <h2 id="doctor-patient-title">{patient.name}</h2>
          <p>
            Doctor-scoped history for patients connected to your appointments.
            Patient-wide medical records are shown for clinical context; appointment,
            consultation, and prescription history below is limited to your care.
          </p>
        </div>
        <button
          type="button"
          className="doctor-patient-details__button is-secondary"
          onClick={retry}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh
        </button>
      </header>

      <section className="doctor-patient-details__overview" aria-labelledby="patient-overview-title">
        <div className="doctor-patient-details__overview-main">
          <span className="doctor-patient-details__avatar" aria-hidden="true">
            {(patient.name || "P").trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <span className="doctor-patient-details__overview-label">Patient</span>
            <h3 id="patient-overview-title">{patient.name}</h3>
            <div className="doctor-patient-details__badges">
              <span className={`doctor-patient-details__badge ${accountStatusClass(patient.accountStatus)}`}>
                {accountStatusLabel(patient.accountStatus)}
              </span>
              <span className="doctor-patient-details__reference">
                Reference <code title={patient.identifier}>{formatReference(patient.identifier)}</code>
              </span>
            </div>
          </div>
        </div>

        <dl className="doctor-patient-details__facts">
          <div>
            <dt><CalendarDays size={15} aria-hidden="true" /> Date of birth</dt>
            <dd>{formatDateOnly(patient.dateOfBirth)}</dd>
          </div>
          <div>
            <dt><UserRound size={15} aria-hidden="true" /> Age</dt>
            <dd>{formatAge(patient.age, patient.dateOfBirth)}</dd>
          </div>
          <div>
            <dt><Activity size={15} aria-hidden="true" /> Blood group</dt>
            <dd>{patient.bloodGroup || "Not recorded"}</dd>
          </div>
          <div>
            <dt><Mail size={15} aria-hidden="true" /> Contact email</dt>
            <dd>{patient.email || "Not shared"}</dd>
          </div>
          <div>
            <dt><Phone size={15} aria-hidden="true" /> Emergency contact</dt>
            <dd>
              {patient.emergencyContact
                ? `${patient.emergencyContact.name} (${patient.emergencyContact.relationship}) · ${patient.emergencyContact.phone}`
                : "Not recorded"}
            </dd>
          </div>
          <div>
            <dt><History size={15} aria-hidden="true" /> Patient since</dt>
            <dd>{formatDate(patient.registeredAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="doctor-patient-details__stats" aria-label="Patient summary">
        <Stat label="Total appointments" value={summary.totalAppointments} Icon={CalendarDays} />
        <Stat label="Completed visits" value={summary.completedAppointments} Icon={CheckCircle2} />
        <Stat label="Upcoming appointments" value={summary.upcomingAppointments} Icon={CalendarClock} />
        <Stat label="Consultations" value={summary.totalConsultations} Icon={ClipboardList} />
        <Stat label="Your prescriptions" value={summary.totalPrescriptions} Icon={Pill} />
      </section>

      <div className="doctor-patient-details__layout">
        <div className="doctor-patient-details__main">
          <section className="doctor-patient-details__card" aria-labelledby="upcoming-visits-title">
            <SectionHeading
              eyebrow="UPCOMING"
              title="Upcoming appointments"
              id="upcoming-visits-title"
              count={upcomingAppointments.length}
            />
            {upcomingAppointments.length === 0 ? (
              <EmptyBlock>No upcoming appointment is scheduled with this patient.</EmptyBlock>
            ) : (
              <ul className="doctor-patient-details__list">
                {upcomingAppointments.map((appointment) => (
                  <AppointmentRow key={appointment.id} appointment={appointment} />
                ))}
              </ul>
            )}
          </section>

          <section className="doctor-patient-details__card" aria-labelledby="appointment-history-title">
            <SectionHeading
              eyebrow="APPOINTMENT HISTORY"
              title="Your appointments with this patient"
              id="appointment-history-title"
              count={appointmentHistory.length}
            />
            {appointmentHistory.length === 0 ? (
              <EmptyBlock>No appointments were found for this patient.</EmptyBlock>
            ) : (
              <ul className="doctor-patient-details__list">
                {appointmentHistory.map((appointment) => (
                  <AppointmentRow
                    key={`history-${appointment.id}`}
                    appointment={appointment}
                    showConsultationLink={false}
                  />
                ))}
              </ul>
            )}
          </section>

          <section className="doctor-patient-details__card" aria-labelledby="consultation-history-title">
            <SectionHeading
              eyebrow="CONSULTATIONS"
              title="Consultation history"
              id="consultation-history-title"
              count={consultations.length}
            />
            {consultations.length === 0 ? (
              <EmptyBlock>No consultation has been recorded by you for this patient.</EmptyBlock>
            ) : (
              <ul className="doctor-patient-details__list">
                {consultations.map((consultation) => (
                  <li className="doctor-patient-details__record" key={consultation.id}>
                    <div>
                      <strong>
                        {consultation.primaryDiagnosis || consultation.chiefComplaint || "Consultation"}
                      </strong>
                      <span>
                        {formatDateTime(consultation.createdAt)}
                        {consultation.primaryDiagnosis && consultation.chiefComplaint
                          ? ` · ${consultation.chiefComplaint}`
                          : ""}
                      </span>
                      {consultation.followUpDate && (
                        <span>Follow-up recommended {formatDateOnly(consultation.followUpDate)}</span>
                      )}
                    </div>
                    {consultation.appointmentId && (
                      <Link
                        className="doctor-patient-details__record-link"
                        to={`/doctor/appointments/${encodeURIComponent(consultation.appointmentId)}/consultation`}
                      >
                        Open consultation
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="doctor-patient-details__card" aria-labelledby="prescription-history-title">
            <div className="doctor-patient-details__section-heading">
              <div>
                <span className="doctor-patient-details__eyebrow">PRESCRIPTIONS</span>
                <h3 id="prescription-history-title">Your prescriptions for this patient</h3>
                <p>Only prescriptions recorded by you are included.</p>
              </div>
              <Link className="doctor-patient-details__record-link" to="/doctor/prescriptions">
                All prescriptions
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {prescriptions.length === 0 ? (
              <EmptyBlock>No prescription has been recorded by you for this patient.</EmptyBlock>
            ) : (
              <ul className="doctor-patient-details__list">
                {prescriptions.map((prescription) => (
                  <li className="doctor-patient-details__record" key={prescription.id}>
                    <div>
                      <strong>{prescription.prescriptionNumber}</strong>
                      <span>
                        {formatDate(prescription.issueDate)} ·{" "}
                        {prescription.medicationSummary || "No medication summary"}
                      </span>
                      <span>
                        <span className={`doctor-patient-details__status ${prescriptionStatusClass(prescription.status)}`}>
                          {prescriptionStatusLabel(prescription.status)}
                        </span>
                        {prescription.finalizedAt ? " · Finalized" : " · Draft (private)"}
                        {prescription.supersededBy ? " · Superseded" : ""}
                      </span>
                    </div>
                    <div className="doctor-patient-details__record-actions">
                      <Link
                        className="doctor-patient-details__record-link"
                        to={`/doctor/prescriptions/${encodeURIComponent(prescription.id)}`}
                      >
                        View details
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                      {prescription.appointment?.id && (
                        <Link
                          className="doctor-patient-details__record-link is-muted"
                          to={`/doctor/appointments/${encodeURIComponent(prescription.appointment.id)}/consultation/prescriptions`}
                        >
                          Prescription workspace
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="doctor-patient-details__side">
          <section className="doctor-patient-details__card" aria-labelledby="medical-history-title">
            <SectionHeading
              eyebrow="MEDICAL HISTORY"
              title="Medical history"
              id="medical-history-title"
              count={medicalHistory.length}
            />
            {medicalHistory.length === 0 ? (
              <EmptyBlock>No medical history is recorded.</EmptyBlock>
            ) : (
              <ul className="doctor-patient-details__history-list">
                {medicalHistory.map((record) => (
                  <li key={record.id}>
                    <strong>{record.title}</strong>
                    <span>{record.description || record.category}</span>
                    <small>{formatDate(record.occurredAt || record.recordedAt)}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="doctor-patient-details__card" aria-labelledby="conditions-title">
            <SectionHeading
              eyebrow="CONDITIONS"
              title="Existing conditions"
              id="conditions-title"
              count={conditions.length}
            />
            {conditions.length === 0 ? (
              <EmptyBlock>No conditions are recorded.</EmptyBlock>
            ) : (
              <ul className="doctor-patient-details__history-list">
                {conditions.map((condition) => (
                  <li key={condition.id}>
                    <strong>{condition.name}</strong>
                    <span>
                      {[condition.status, condition.severity, condition.category]
                        .filter(Boolean)
                        .join(" · ") || condition.description || "Condition recorded"}
                    </span>
                    <small>{formatDate(condition.diagnosedAt || condition.recordedAt)}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="doctor-patient-details__card" aria-labelledby="allergies-title">
            <SectionHeading
              eyebrow="ALLERGIES"
              title="Allergies"
              id="allergies-title"
              count={allergies.length}
            />
            {allergies.length === 0 ? (
              <EmptyBlock>No allergies are recorded.</EmptyBlock>
            ) : (
              <ul className="doctor-patient-details__history-list">
                {allergies.map((allergy) => (
                  <li key={allergy.id}>
                    <strong>{allergy.name}</strong>
                    <span>
                      {[allergy.severity, allergy.category, allergy.reaction]
                        .filter(Boolean)
                        .join(" · ") || "Allergy recorded"}
                    </span>
                    <small>{formatDate(allergy.identifiedAt || allergy.recordedAt)}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="doctor-patient-details__card is-guidance">
            <div className="doctor-patient-details__guidance">
              <ShieldCheck size={19} aria-hidden="true" />
              <div>
                <h3>Authorized access</h3>
                <p>
                  This profile is visible because an appointment connects this patient
                  to your account. No other doctor&apos;s prescriptions or appointment
                  records are shown.
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

function BackLink() {
  return (
    <div className="doctor-patient-details__back-row">
      <Link className="doctor-patient-details__back" to="/doctor/patients">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to patients
      </Link>
      <Link className="doctor-patient-details__back" to="/doctor/appointments">
        <CalendarDays size={16} aria-hidden="true" />
        Appointments
      </Link>
    </div>
  );
}

function SectionHeading({ eyebrow, title, id, count }) {
  return (
    <div className="doctor-patient-details__section-heading">
      <div>
        <span className="doctor-patient-details__eyebrow">{eyebrow}</span>
        <h3 id={id}>{title}</h3>
      </div>
      <span className="doctor-patient-details__count">{count}</span>
    </div>
  );
}

function AppointmentRow({ appointment, showConsultationLink = true }) {
  const canOpenConsultation =
    showConsultationLink &&
    CONSULTATION_ELIGIBLE_STATUSES.includes(appointment.status);

  return (
    <li className="doctor-patient-details__record">
      <div>
        <div className="doctor-patient-details__record-title">
          <strong>{formatDateTime(appointment.scheduledAt)}</strong>
          <span className={`doctor-patient-details__status ${appointmentStatusClass(appointment.status)}`}>
            {appointmentStatusLabel(appointment.status)}
          </span>
        </div>
        <span>
          {appointment.type === "video" ? "Video consultation" : "In-person consultation"}
          {appointment.durationMinutes ? ` · ${appointment.durationMinutes} min` : ""}
          {appointment.reason ? ` · ${appointment.reason}` : ""}
        </span>
        {appointment.hasConsultation && (
          <span className="doctor-patient-details__hint">Consultation documented</span>
        )}
      </div>
      <div className="doctor-patient-details__record-actions">
        <Link
          className="doctor-patient-details__record-link"
          to={`/doctor/appointments/${encodeURIComponent(appointment.id)}`}
        >
          Appointment details
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
        {canOpenConsultation && (
          <Link
            className="doctor-patient-details__record-link is-muted"
            to={`/doctor/appointments/${encodeURIComponent(appointment.id)}/consultation`}
          >
            <ClipboardList size={14} aria-hidden="true" />
            Open consultation
          </Link>
        )}
      </div>
    </li>
  );
}

export default DoctorPatientDetailsPage;
