import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Mail,
  MessageSquare,
  Phone,
  UserRound,
} from "lucide-react";

import { getPatientAdministrativeDetails } from "../../../services/receptionistService";
import {
  AppointmentStatusBadge,
  InlineNotice,
  ReceptionistEmpty,
  ReceptionistError,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import {
  formatAppointmentTime,
  readableDate,
} from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

const STATUS_LABELS = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
  pending_verification: "Pending verification",
};

function PatientDetailsPage() {
  const { patientId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // Reset request state when the patient or retry key changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getPatientAdministrativeDetails(patientId)
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            requestError.response?.data?.message ||
              "We couldn’t load this patient."
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [patientId, retryKey]);

  const patient = data?.patient;

  if (loading) {
    return (
      <div className="staff-page">
        <ReceptionistLoading label="Loading patient administrative profile…" />
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="staff-page">
        <ReceptionistError
          title="Patient profile unavailable"
          description={error || "The patient could not be found."}
          onRetry={() => setRetryKey((value) => value + 1)}
        />
        <Link className="staff-button staff-button--secondary" to="/staff/receptionist/patients">
          <ArrowLeft size={14} aria-hidden="true" />
          Back to patient lookup
        </Link>
      </div>
    );
  }

  const bookingLink = `/staff/receptionist/appointments/new?patientId=${encodeURIComponent(patient.id)}`;
  const rescheduleLink = `/staff/receptionist/reschedule?patientId=${encodeURIComponent(patient.id)}`;
  const communicationLink = `/staff/receptionist/communication?patientId=${encodeURIComponent(patient.id)}`;

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Administrative patient profile"
        title={patient.fullName}
        subtitle="Administrative details only. Clinical notes, diagnoses and prescriptions are not available in the receptionist module."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/receptionist/patients"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to lookup
        </Link>
      </ReceptionistHeader>

      {patient.status !== "active" && (
        <InlineNotice tone="warning">
          This patient’s account is {STATUS_LABELS[patient.status] || patient.status}.
          Booking through the existing appointment engine requires an active,
          verified patient account.
        </InlineNotice>
      )}

      <div className="staff-grid staff-grid--two">
        <div className="staff-stack">
          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">
                  <UserRound size={16} aria-hidden="true" />
                  Patient information
                </h3>
                <p className="staff-panel__subtitle">
                  Registered {patient.registeredAt ? readableDate(patient.registeredAt.slice(0, 10)) : "—"}
                </p>
              </div>
              <span
                className={`receptionist-badge receptionist-badge--patient-${String(
                  patient.status
                ).replaceAll("_", "-")}`}
              >
                {STATUS_LABELS[patient.status] || patient.status}
              </span>
            </div>

            <dl className="receptionist-detail-grid">
              <div>
                <dt>Patient identifier</dt>
                <dd><code className="receptionist-id">{patient.id}</code></dd>
              </div>
              <div>
                <dt>Date of birth</dt>
                <dd>{patient.dateOfBirth || "Not provided"}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>
                  <span className="receptionist-inline-icon">
                    <Phone size={13} aria-hidden="true" />
                    {patient.phone || "Not provided"}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>
                  <span className="receptionist-inline-icon">
                    <Mail size={13} aria-hidden="true" />
                    {patient.email}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Email verification</dt>
                <dd>
                  {patient.isEmailVerified ? (
                    <span className="receptionist-inline-icon receptionist-inline-icon--ok">
                      <CheckCircle2 size={13} aria-hidden="true" />
                      Verified
                    </span>
                  ) : (
                    "Not verified"
                  )}
                </dd>
              </div>
              <div className="receptionist-detail-grid__wide">
                <dt>Address</dt>
                <dd>{patient.address || "Not provided"}</dd>
              </div>
              <div className="receptionist-detail-grid__wide">
                <dt>Emergency contact</dt>
                <dd>
                  {patient.emergencyContact
                    ? `${patient.emergencyContact.name} (${patient.emergencyContact.relationship}) · ${patient.emergencyContact.phone}`
                    : "Not provided"}
                </dd>
              </div>
            </dl>

            <div className="receptionist-actions receptionist-actions--wrap">
              <Link className="staff-button staff-button--primary" to={bookingLink}>
                <CalendarCheck size={14} aria-hidden="true" />
                Book appointment
              </Link>
              <Link className="staff-button staff-button--secondary" to={rescheduleLink}>
                <CalendarClock size={14} aria-hidden="true" />
                Reschedule
              </Link>
              <Link className="staff-button staff-button--secondary" to={communicationLink}>
                <MessageSquare size={14} aria-hidden="true" />
                Send message
              </Link>
            </div>
          </section>

          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">Appointment summary</h3>
                <p className="staff-panel__subtitle">
                  Administrative counts from the existing appointment records.
                </p>
              </div>
            </div>
            <div className="receptionist-mini-stats">
              <div>
                <strong>{data.appointmentSummary?.upcoming ?? 0}</strong>
                <span>Upcoming</span>
              </div>
              <div>
                <strong>{data.appointmentSummary?.today ?? 0}</strong>
                <span>Today</span>
              </div>
              <div>
                <strong>{data.appointments?.length ?? 0}</strong>
                <span>Recent records</span>
              </div>
            </div>
          </section>
        </div>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Recent appointments</h3>
              <p className="staff-panel__subtitle">
                No clinical reason, notes or prescription content is shown.
              </p>
            </div>
          </div>

          {data.appointments?.length ? (
            <ul className="receptionist-appointment-list">
              {data.appointments.map((appointment) => (
                <li className="receptionist-appointment-list__item" key={appointment.id}>
                  <div className="receptionist-appointment-list__main">
                    <strong>
                      {appointment.doctor?.name
                        ? `Dr. ${appointment.doctor.name}`
                        : "Doctor unavailable"}
                    </strong>
                    <span>
                      {formatAppointmentTime(appointment.scheduledAt, "Asia/Kolkata")}
                    </span>
                    <span className="receptionist-muted">
                      {appointment.durationMinutes} min · {appointment.type.replaceAll("_", " ")}
                    </span>
                  </div>
                  <div className="receptionist-appointment-list__meta">
                    <AppointmentStatusBadge status={appointment.status} />
                    {appointment.checkedInAt && (
                      <span className="receptionist-meta-pill">Checked in</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ReceptionistEmpty
              title="No appointments on record"
              description="Book an appointment to create the first administrative appointment record."
            />
          )}
        </section>
      </div>
    </div>
  );
}

export default PatientDetailsPage;
