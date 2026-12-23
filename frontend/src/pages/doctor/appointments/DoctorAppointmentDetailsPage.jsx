import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Globe2,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  UserRound,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import {
  cancelAppointment,
  completeAppointment,
  confirmAppointment,
  getAppointmentById,
  markAppointmentNoShow,
} from "../../../services/doctorAppointmentService";
import {
  actionEligibility,
  formatAppointmentDateTime,
  getActionError,
  statusClass,
  statusLabel,
  typeLabel,
} from "./appointmentUtils";
import "./DoctorAppointmentDetailsPage.css";

const ACTION_COPY = {
  confirm: {
    title: "Confirm this appointment?",
    description:
      "The appointment will move from pending to confirmed. The patient will be notified through the existing in-app notification system.",
    confirmLabel: "Confirm appointment",
    busyLabel: "Confirming…",
    tone: "primary",
    message: "Appointment confirmed successfully.",
  },
  cancel: {
    title: "Cancel this appointment?",
    description:
      "The appointment will be cancelled for the patient and the reserved time slot will be released through the existing booking rules. The appointment record is kept.",
    confirmLabel: "Cancel appointment",
    busyLabel: "Cancelling…",
    tone: "danger",
    message: "Appointment cancelled successfully.",
  },
  complete: {
    title: "Complete this appointment?",
    description:
      "Use this after the visit has taken place. A completion timestamp will be recorded and the patient will be notified in the app.",
    confirmLabel: "Complete appointment",
    busyLabel: "Completing…",
    tone: "primary",
    message: "Appointment completed successfully.",
  },
  noShow: {
    title: "Mark this appointment as a no-show?",
    description:
      "Only use this when the patient did not attend after the scheduled appointment time has fully ended. A no-show timestamp will be recorded and the patient will be notified in the app.",
    confirmLabel: "Mark as no-show",
    busyLabel: "Recording no-show…",
    tone: "warning",
    message: "Appointment marked as a no-show.",
  },
};

function DoctorAppointmentDetailsPage() {
  const { appointmentId } = useParams();
  const [requestState, setRequestState] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [dialog, setDialog] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const requestVersion = `${appointmentId}:${retryKey}:${refreshKey}`;
  const isCurrent = requestState?.requestVersion === requestVersion;
  const loading = !isCurrent || requestState.phase === "loading";
  const appointment = isCurrent ? requestState.appointment : null;
  const timezone = isCurrent ? requestState.timezone || "UTC" : "UTC";
  const notFound = isCurrent && requestState.phase === "notFound";
  const error = isCurrent ? requestState.error || "" : "";

  useEffect(() => {
    const controller = new AbortController();
    getAppointmentById(appointmentId, { signal: controller.signal })
      .then((data) => {
        if (!data?.appointment?.id || data.appointment.id !== appointmentId) {
          throw new Error("The appointment response was incomplete.");
        }
        setRequestState({
          requestVersion,
          phase: "loaded",
          appointment: data.appointment,
          timezone: data.timezone || "UTC",
        });
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        if (requestError.response?.status === 404) {
          setRequestState({ requestVersion, phase: "notFound" });
          return;
        }
        setRequestState({
          requestVersion,
          phase: "error",
          error:
            requestError.response?.data?.message ||
            "We couldn't load this appointment. Please try again.",
        });
      });
    return () => controller.abort();
  }, [appointmentId, requestVersion]);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) setDialog(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, submitting]);

  const retry = () => {
    setFeedback("");
    setRetryKey((key) => key + 1);
  };
  const openDialog = (type) => {
    setDialog(type);
    setCancelReason("");
    setDialogError("");
  };
  const closeDialog = () => {
    if (submitting) return;
    setDialog(null);
    setDialogError("");
  };

  const submitAction = async () => {
    if (!dialog || submitting) return;
    setSubmitting(true);
    setDialogError("");
    try {
      if (dialog === "confirm") await confirmAppointment(appointmentId);
      if (dialog === "cancel") await cancelAppointment(appointmentId, cancelReason.trim());
      if (dialog === "complete") await completeAppointment(appointmentId);
      if (dialog === "noShow") await markAppointmentNoShow(appointmentId);
      setFeedback(ACTION_COPY[dialog].message);
      setDialog(null);
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setDialogError(
        getActionError(requestError, "The appointment could not be updated. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const scheduled = appointment
    ? formatAppointmentDateTime(appointment.scheduledAt, timezone)
    : null;
  const created = appointment?.createdAt
    ? formatAppointmentDateTime(appointment.createdAt, timezone)
    : null;
  const confirmed = appointment?.confirmedAt
    ? formatAppointmentDateTime(appointment.confirmedAt, timezone)
    : null;
  const cancelled = appointment?.cancelledAt
    ? formatAppointmentDateTime(appointment.cancelledAt, timezone)
    : null;
  const completed = appointment?.completedAt
    ? formatAppointmentDateTime(appointment.completedAt, timezone)
    : null;
  const noShow = appointment?.noShowAt
    ? formatAppointmentDateTime(appointment.noShowAt, timezone)
    : null;
  const eligibility = appointment ? actionEligibility(appointment) : null;
  const hasActions =
    eligibility &&
    (eligibility.confirm || eligibility.cancel || eligibility.complete || eligibility.noShow);

  return (
    <main className="doctor-appointment-detail" aria-labelledby="doctor-appointment-detail-title">
      <Link className="doctor-appointment-detail__back" to="/doctor/appointments">
        <ArrowLeft size={17} aria-hidden="true" />
        Back to appointments
      </Link>

      <header className="doctor-appointment-detail__intro">
        <div>
          <span className="doctor-appointment-detail__eyebrow">APPOINTMENT DETAILS</span>
          <h2 id="doctor-appointment-detail-title">Visit management</h2>
          <p>Review the appointment and take an explicit, validated action when appropriate.</p>
        </div>
        <span className="doctor-appointment-detail__meta-chip">
          <Globe2 size={14} aria-hidden="true" />
          {timezone}
        </span>
      </header>

      {loading && (
        <section className="doctor-appointment-detail__state" role="status">
          <span className="doctor-appointment-detail__spinner" aria-hidden="true" />
          <p>Loading appointment details…</p>
        </section>
      )}

      {!loading && notFound && (
        <section className="doctor-appointment-detail__state is-error" role="alert">
          <XCircle size={26} aria-hidden="true" />
          <h3>Appointment not found</h3>
          <p>This appointment does not exist or is not assigned to your account.</p>
          <Link className="doctor-appointment-detail__button is-secondary" to="/doctor/appointments">
            Return to appointments
          </Link>
        </section>
      )}

      {!loading && error && (
        <section className="doctor-appointment-detail__state is-error" role="alert">
          <AlertTriangle size={26} aria-hidden="true" />
          <h3>Unable to load appointment</h3>
          <p>{error}</p>
          <div className="doctor-appointment-detail__state-actions">
            <button type="button" className="doctor-appointment-detail__button is-primary" onClick={retry}>
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </button>
            <Link className="doctor-appointment-detail__button is-secondary" to="/doctor/appointments">
              Return to appointments
            </Link>
          </div>
        </section>
      )}

      {!loading && appointment && (
        <>
          {feedback && (
            <p className="doctor-appointment-detail__feedback" role="status">
              <CheckCircle2 size={17} aria-hidden="true" />
              {feedback}
            </p>
          )}

          <section className="doctor-appointment-detail__card" aria-labelledby="appointment-overview-title">
            <div className="doctor-appointment-detail__card-heading">
              <div>
                <span className="doctor-appointment-detail__eyebrow">OVERVIEW</span>
                <h3 id="appointment-overview-title">Appointment information</h3>
              </div>
              <span className={`doctor-appointment-detail__status ${statusClass(appointment.status)}`}>
                {statusLabel(appointment.status)}
              </span>
            </div>

            <div className="doctor-appointment-detail__patient">
              <span className="doctor-appointment-detail__avatar" aria-hidden="true">
                {(appointment.patientName || "P").trim().charAt(0).toUpperCase()}
              </span>
              <div>
                <span>Patient</span>
                <strong>{appointment.patientName}</strong>
              </div>
              <span className="doctor-appointment-detail__privacy">
                <ShieldCheck size={15} aria-hidden="true" />
                Minimum patient information only
              </span>
            </div>

            <dl className="doctor-appointment-detail__facts">
              <div>
                <dt><CalendarDays size={16} aria-hidden="true" /> Scheduled date</dt>
                <dd>{scheduled?.date || "Date unavailable"}</dd>
              </div>
              <div>
                <dt><Clock3 size={16} aria-hidden="true" /> Scheduled time</dt>
                <dd>{scheduled ? `${scheduled.time} · ${scheduled.timezone}` : "Time unavailable"}</dd>
              </div>
              <div>
                <dt><Stethoscope size={16} aria-hidden="true" /> Appointment type</dt>
                <dd>{typeLabel(appointment.type)}</dd>
              </div>
              <div>
                <dt><CalendarClock size={16} aria-hidden="true" /> Duration</dt>
                <dd>{appointment.durationMinutes} minutes</dd>
              </div>
              <div>
                <dt>Appointment reference</dt>
                <dd className="doctor-appointment-detail__reference">{appointment.id}</dd>
              </div>
              {created && (
                <div>
                  <dt>Booked on</dt>
                  <dd>{created.date} · {created.time}</dd>
                </div>
              )}
            </dl>

            {appointment.reason && (
              <div className="doctor-appointment-detail__note">
                <h4>Reason for visit</h4>
                <p>{appointment.reason}</p>
              </div>
            )}

            {["pending", "confirmed", "completed"].includes(appointment.status) && (
              <div className="doctor-appointment-detail__consultation">
                <div>
                  <h4>
                    <ClipboardList size={17} aria-hidden="true" />
                    Patient consultation
                  </h4>
                  <p>
                    Review medical history, allergies, vitals, and document this visit in the
                    dedicated consultation workspace.
                  </p>
                </div>
                <Link
                  className="doctor-appointment-detail__button is-primary"
                  to={`/doctor/appointments/${encodeURIComponent(appointment.id)}/consultation`}
                >
                  Open consultation
                </Link>
              </div>
            )}

            {confirmed && appointment.status !== "pending" && (
              <div className="doctor-appointment-detail__note is-confirmed">
                <h4><MailCheck size={17} aria-hidden="true" /> Confirmation information</h4>
                <p>Confirmed on {confirmed.date} at {confirmed.time} · {confirmed.timezone}</p>
              </div>
            )}

            {appointment.status === "cancelled" && (
              <div className="doctor-appointment-detail__note is-cancelled">
                <h4>Cancellation information</h4>
                <p>{appointment.cancellationReason || "No cancellation reason was recorded."}</p>
                {cancelled && <small>Cancelled on {cancelled.date} at {cancelled.time} · {cancelled.timezone}</small>}
              </div>
            )}

            {appointment.status === "completed" && (
              <div className="doctor-appointment-detail__note is-completed">
                <h4><CheckCircle2 size={17} aria-hidden="true" /> Completion information</h4>
                <p>
                  {completed
                    ? `Completed on ${completed.date} at ${completed.time} · ${completed.timezone}`
                    : "This appointment is marked completed."}
                </p>
              </div>
            )}

            {appointment.status === "no_show" && (
              <div className="doctor-appointment-detail__note is-no-show">
                <h4><AlertTriangle size={17} aria-hidden="true" /> No-show information</h4>
                <p>
                  {noShow
                    ? `Recorded as a no-show on ${noShow.date} at ${noShow.time} · ${noShow.timezone}`
                    : "This appointment is recorded as a no-show."}
                </p>
              </div>
            )}

            {hasActions && (
              <div className="doctor-appointment-detail__actions" aria-label="Appointment actions">
                {eligibility.confirm && (
                  <button type="button" className="is-primary" onClick={() => openDialog("confirm")}>
                    <CheckCircle2 size={17} aria-hidden="true" />
                    Confirm appointment
                  </button>
                )}
                {eligibility.cancel && (
                  <button type="button" className="is-danger" onClick={() => openDialog("cancel")}>
                    <XCircle size={17} aria-hidden="true" />
                    Cancel appointment
                  </button>
                )}
                {eligibility.complete && (
                  <button type="button" className="is-primary" onClick={() => openDialog("complete")}>
                    <CheckCircle2 size={17} aria-hidden="true" />
                    Complete appointment
                  </button>
                )}
                {eligibility.noShow && (
                  <button type="button" className="is-warning" onClick={() => openDialog("noShow")}>
                    <AlertTriangle size={17} aria-hidden="true" />
                    Mark as no-show
                  </button>
                )}
              </div>
            )}

            {!hasActions && (
              <p className="doctor-appointment-detail__no-actions">
                <UserRound size={16} aria-hidden="true" />
                No lifecycle actions are available for this appointment in its current state.
              </p>
            )}
          </section>
        </>
      )}

      {dialog && (
        <div className="doctor-appointment-detail__dialog-backdrop">
          <section
            className="doctor-appointment-detail__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="doctor-appointment-action-title"
            aria-describedby="doctor-appointment-action-description"
          >
            <div className="doctor-appointment-detail__dialog-heading">
              <span className={`doctor-appointment-detail__dialog-icon is-${ACTION_COPY[dialog].tone}`}>
                {dialog === "confirm" || dialog === "complete" ? (
                  <CheckCircle2 size={21} aria-hidden="true" />
                ) : (
                  <AlertTriangle size={21} aria-hidden="true" />
                )}
              </span>
              <div>
                <h3 id="doctor-appointment-action-title">{ACTION_COPY[dialog].title}</h3>
                <p id="doctor-appointment-action-description">{ACTION_COPY[dialog].description}</p>
              </div>
            </div>

            {dialog === "cancel" && (
              <label className="doctor-appointment-detail__reason">
                <span>Cancellation reason <small>(optional, up to 300 characters)</small></span>
                <textarea
                  value={cancelReason}
                  maxLength={300}
                  rows={3}
                  onChange={(event) => setCancelReason(event.target.value)}
                  placeholder="Let the patient know why this appointment is being cancelled."
                  disabled={submitting}
                />
                <small>{cancelReason.length}/300</small>
              </label>
            )}

            {dialog === "noShow" && (
              <p className="doctor-appointment-detail__dialog-warning">
                The appointment must already have ended. Marking a no-show does not automatically
                change any other appointment or schedule record.
              </p>
            )}

            {dialogError && (
              <p className="doctor-appointment-detail__dialog-error" role="alert">{dialogError}</p>
            )}

            <div className="doctor-appointment-detail__dialog-actions">
              <button
                type="button"
                className="doctor-appointment-detail__button is-secondary"
                onClick={closeDialog}
                disabled={submitting}
              >
                Keep appointment
              </button>
              <button
                type="button"
                className={`doctor-appointment-detail__button ${ACTION_COPY[dialog].tone === "danger" ? "is-danger" : ACTION_COPY[dialog].tone === "warning" ? "is-warning" : "is-primary"}`}
                onClick={submitAction}
                disabled={submitting}
                autoFocus
              >
                {submitting ? ACTION_COPY[dialog].busyLabel : ACTION_COPY[dialog].confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default DoctorAppointmentDetailsPage;
