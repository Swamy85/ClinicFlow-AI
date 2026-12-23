import { useEffect, useState } from "react";
import { ArrowLeft, CalendarClock, CheckCircle2, Clock3, RefreshCw, Stethoscope } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";

import CancelAppointment from "./CancelAppointment";
import RescheduleAppointment from "./RescheduleAppointment";
import { getPatientAppointmentById } from "../../services/appointmentService";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";

import "./AppointmentDetailsPage.css";

const statusLabels = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

const formatDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
  return {
    date: new Intl.DateTimeFormat(undefined, { timeZone: timezone, dateStyle: "full" }).format(date),
    time: new Intl.DateTimeFormat(undefined, { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(date),
    timezone,
  };
};

const formatType = (type) => type === "video" ? "Video consultation" : "In-person consultation";

function AppointmentDetailsPage() {
  const { appointmentId } = useParams();
  const location = useLocation();
  const [requestState, setRequestState] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [actionRefreshKey, setActionRefreshKey] = useState(0);
  const [actionMessage, setActionMessage] = useState("");
  const [openPanel, setOpenPanel] = useState(null);
  const requestVersion = `${retryKey}:${actionRefreshKey}`;
  const isCurrentRequest = requestState?.appointmentId === appointmentId && requestState.requestVersion === requestVersion;
  const loading = !isCurrentRequest || requestState.phase === "loading";
  const appointment = isCurrentRequest ? requestState.appointment : null;
  const notFound = isCurrentRequest && requestState.phase === "notFound";
  const error = isCurrentRequest ? requestState.error || "" : "";
  const visibleActionMessage = actionMessage?.appointmentId === appointmentId ? actionMessage.message : "";
  const showReschedule = openPanel?.appointmentId === appointmentId && openPanel.type === "reschedule";
  const showCancel = openPanel?.appointmentId === appointmentId && openPanel.type === "cancel";

  useEffect(() => {
    const controller = new AbortController();

    getPatientAppointmentById(appointmentId, { signal: controller.signal })
      .then((response) => {
        const result = response?.data?.appointment;
        if (!result?.id || result.id !== appointmentId || !result.status) {
          throw new Error("The appointment response was incomplete.");
        }
        setRequestState({ appointmentId, requestVersion, phase: "loaded", appointment: result });
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        if (requestError.response?.status === 404) {
          setRequestState({ appointmentId, requestVersion, phase: "notFound" });
          return;
        }
        if (requestError.response?.status === 401) {
          setRequestState({ appointmentId, requestVersion, phase: "error", error: "Your patient session has expired. Sign in to view this appointment." });
          return;
        }
        if (requestError.response?.status === 403) {
          setRequestState({ appointmentId, requestVersion, phase: "error", error: "You don't have permission to view this appointment." });
          return;
        }
        console.error("Unable to load appointment details", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setRequestState({
          appointmentId,
          requestVersion,
          phase: "error",
          error: requestError.response?.data?.message || "We couldn't load this appointment. Please try again.",
        });
      });
    return () => controller.abort();
  }, [appointmentId, requestVersion]);

  const returnToHistory = location.state?.from === "history";
  const returnHref = returnToHistory
    ? "/patient/appointments#patient-appointments-history"
    : "/patient/appointments#patient-appointments-upcoming";
  const returnLabel = returnToHistory ? "Back to appointment history" : "Back to upcoming appointments";
  const scheduled = appointment ? formatDateTime(appointment.scheduledAt) : null;
  const created = appointment?.createdAt ? formatDateTime(appointment.createdAt) : null;
  const cancelled = appointment?.cancelledAt ? formatDateTime(appointment.cancelledAt) : null;
  const canManage = appointment && ["pending", "confirmed"].includes(appointment.status) && new Date(appointment.scheduledAt) > new Date();

  const reloadAfterAction = (message) => {
    setActionMessage({ appointmentId, message });
    setOpenPanel(null);
    setActionRefreshKey((key) => key + 1);
  };

  return (
    <main className="appointment-details-page">
      <div className="appointment-details-page__shell">
        <Link className="appointment-details-page__back" to={returnHref}>
          <ArrowLeft size={17} aria-hidden="true" /> {returnLabel}
        </Link>

        <header className="appointment-details-page__heading">
          <div>
            <span>YOUR PATIENT PORTAL</span>
            <h1>Appointment details</h1>
            <p>View the schedule and information for this visit.</p>
          </div>
          <div className="appointment-details-page__heading-actions">
            <CalendarClock size={26} aria-hidden="true" />
            <PatientPortalHeaderActions />
          </div>
        </header>

        {loading && (
          <div className="appointment-details-page__state" role="status">
            <span className="appointment-details-page__spinner" />
            <span>Loading appointment details…</span>
          </div>
        )}

        {!loading && notFound && (
          <div className="appointment-details-page__state is-error" role="alert">
            <strong>Appointment not found</strong>
            <p>This appointment may have been removed or is unavailable to your account.</p>
            <Link to={returnHref}>Return to appointments</Link>
          </div>
        )}

        {!loading && error && (
          <div className="appointment-details-page__state is-error" role="alert">
            <strong>Unable to load appointment</strong>
            <p>{error}</p>
            {error.includes("Sign in") ? (
              <Link to={`/login?redirect=${encodeURIComponent(`/patient/appointments/${appointmentId}`)}`}>Sign in</Link>
            ) : (
              <button type="button" onClick={() => setRetryKey((key) => key + 1)}><RefreshCw size={15} /> Try again</button>
            )}
            <Link to={returnHref}>Return to appointments</Link>
          </div>
        )}

        {!loading && appointment && (
          <>
            {visibleActionMessage && <p className="appointment-details-page__feedback" role="status"><CheckCircle2 size={17} /> {visibleActionMessage}</p>}
            <section className="appointment-details-page__card" aria-labelledby="appointment-details-overview-title">
              <div className="appointment-details-page__card-heading">
                <div>
                  <span>APPOINTMENT OVERVIEW</span>
                  <h2 id="appointment-details-overview-title">Visit information</h2>
                </div>
                <span className={`appointment-details-page__status is-${appointment.status}`}>
                  {statusLabels[appointment.status] || appointment.status}
                </span>
              </div>

              <div className="appointment-details-page__doctor">
                <span className="appointment-details-page__doctor-icon"><Stethoscope size={22} /></span>
                <div>
                  <strong>{appointment.doctor?.name ? `Dr. ${appointment.doctor.name}` : "Doctor details unavailable"}</strong>
                  {appointment.doctor?.designation && <span>{appointment.doctor.designation}</span>}
                </div>
              </div>

              <dl className="appointment-details-page__facts">
                <div>
                  <dt><CalendarClock size={16} /> Scheduled date</dt>
                  <dd>{scheduled?.date || "Date unavailable"}</dd>
                </div>
                <div>
                  <dt><Clock3 size={16} /> Scheduled time</dt>
                  <dd>{scheduled ? `${scheduled.time} · ${scheduled.timezone}` : "Time unavailable"}</dd>
                </div>
                <div><dt>Appointment type</dt><dd>{formatType(appointment.type)}</dd></div>
                <div><dt>Duration</dt><dd>{appointment.durationMinutes} minutes</dd></div>
                {created && <div><dt>Booked on</dt><dd>{created.date} · {created.time} {created.timezone}</dd></div>}
                <div><dt>Appointment reference</dt><dd className="appointment-details-page__reference">{appointment.id}</dd></div>
              </dl>

              {appointment.reason && (
                <div className="appointment-details-page__note">
                  <h3>Reason for visit</h3>
                  <p>{appointment.reason}</p>
                </div>
              )}

              {appointment.status === "cancelled" && (
                <div className="appointment-details-page__note is-cancelled">
                  <h3>Cancellation information</h3>
                  {appointment.cancellationReason && <p>{appointment.cancellationReason}</p>}
                  {cancelled && <small>Cancelled on {cancelled.date} at {cancelled.time} · {cancelled.timezone}</small>}
                </div>
              )}

              {canManage && (
                <div className="appointment-details-page__actions">
                  <button type="button" onClick={() => setOpenPanel(showReschedule ? null : { appointmentId, type: "reschedule" })} aria-expanded={showReschedule}>
                    {showReschedule ? "Close rescheduling" : "Reschedule appointment"}
                  </button>
                  <button type="button" className="is-cancel" onClick={() => setOpenPanel(showCancel ? null : { appointmentId, type: "cancel" })} aria-expanded={showCancel}>
                    {showCancel ? "Close cancellation" : "Cancel appointment"}
                  </button>
                </div>
              )}
            </section>

            {showReschedule && canManage && (
              <RescheduleAppointment
                appointment={{ ...appointment, doctor: appointment.doctor ? { id: appointment.doctor.id, name: appointment.doctor.name } : null }}
                onClose={() => setOpenPanel(null)}
                onRescheduled={() => reloadAfterAction("Appointment rescheduled successfully.")}
              />
            )}
            {showCancel && canManage && (
              <CancelAppointment
                appointment={{ ...appointment, doctor: appointment.doctor ? { id: appointment.doctor.id, name: appointment.doctor.name } : null }}
                onClose={() => setOpenPanel(null)}
                onCancelled={() => reloadAfterAction("Appointment cancelled successfully.")}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default AppointmentDetailsPage;
