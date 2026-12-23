import { useEffect, useState } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

import { getPatientAppointmentHistory } from "../../services/appointmentService";

const PAGE_SIZE = 10;
const statusOptions = [
  { value: "", label: "All appointments" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no_show", label: "No-show" },
];
const statusLabels = Object.fromEntries(statusOptions.filter(({ value }) => value).map(({ value, label }) => [value, label]));

const formatDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: "Date unavailable", time: "Time unavailable" };
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
  return {
    date: new Intl.DateTimeFormat(undefined, { timeZone: timezone, dateStyle: "full" }).format(date),
    time: new Intl.DateTimeFormat(undefined, { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(date),
    timezone,
  };
};

const formatType = (type) => type === "video" ? "Video consultation" : "In-person consultation";

function AppointmentHistory({ refreshKey }) {
  const [appointments, setAppointments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const loadHistory = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await getPatientAppointmentHistory({
          page,
          limit: PAGE_SIZE,
          status,
          signal: controller.signal,
        });
        const data = response?.data;
        if (!Array.isArray(data?.appointments) || !data.pagination || data.pagination.page !== page) {
          throw new Error("Invalid appointment history response.");
        }
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
          return;
        }
        setAppointments(data.appointments);
        setPagination(data.pagination);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error("Unable to load appointment history", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setError(requestError.response?.data?.message || "We couldn't load your appointment history. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    loadHistory();
    return () => controller.abort();
  }, [page, status, refreshKey, retryKey]);

  const changeStatus = (nextStatus) => {
    setStatus(nextStatus);
    setPage(1);
  };

  return (
    <section className="patient-dashboard__history" id="patient-dashboard-history" aria-labelledby="patient-dashboard-history-title">
      <div className="patient-dashboard__history-heading">
        <div>
          <span className="patient-dashboard__card-eyebrow">YOUR APPOINTMENTS</span>
          <h2 id="patient-dashboard-history-title">Appointment history</h2>
          <p>Review past and upcoming visits. Times are shown in your local timezone.</p>
        </div>
        <CalendarClock size={22} aria-hidden="true" />
      </div>

      <div className="patient-dashboard__history-toolbar">
        <label>
          <span>Filter by status</span>
          <select value={status} onChange={(event) => changeStatus(event.target.value)} disabled={loading && appointments.length === 0}>
            {statusOptions.map((option) => <option key={option.value || "all"} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <span className="patient-dashboard__history-total" aria-live="polite">
          {pagination.total} {pagination.total === 1 ? "appointment" : "appointments"}
        </span>
      </div>

      {loading && (
        <div className="patient-dashboard__history-state" role="status">
          <span className="patient-dashboard__loader" />
          <span>Loading appointment history…</span>
        </div>
      )}

      {!loading && error && (
        <div className="patient-dashboard__history-state is-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setRetryKey((key) => key + 1)}><RefreshCw size={15} /> Try again</button>
        </div>
      )}

      {!loading && !error && appointments.length === 0 && (
        <div className="patient-dashboard__history-state">
          <CalendarClock size={22} aria-hidden="true" />
          <span>{status ? `No ${statusLabels[status]?.toLowerCase() || "matching"} appointments found.` : "No appointments found yet."}</span>
        </div>
      )}

      {!loading && !error && appointments.length > 0 && (
        <>
          <ul className="patient-dashboard__history-list">
            {appointments.map((appointment) => {
              const dateTime = formatDateTime(appointment.scheduledAt);
              return (
                <li key={appointment.id}>
                  <Link
                    className="patient-dashboard__history-item"
                    to={`/patient/appointments/${encodeURIComponent(appointment.id)}`}
                    state={{ from: "history" }}
                  >
                    <div className="patient-dashboard__history-date">
                      <strong>{dateTime.date}</strong>
                      <span>{dateTime.time} · {dateTime.timezone}</span>
                    </div>
                    <div className="patient-dashboard__history-doctor">
                      <strong>{appointment.doctor?.name ? `Dr. ${appointment.doctor.name}` : "Doctor details unavailable"}</strong>
                      {appointment.doctor?.designation && <span>{appointment.doctor.designation}</span>}
                      <small>{formatType(appointment.type)} · {appointment.durationMinutes} minutes</small>
                      {appointment.status === "cancelled" && appointment.cancellationReason && (
                        <small>Cancellation reason: {appointment.cancellationReason}</small>
                      )}
                    </div>
                    <span className={`patient-dashboard__history-status is-${appointment.status}`}>
                      {statusLabels[appointment.status] || appointment.status}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {pagination.totalPages > 1 && (
            <nav className="patient-dashboard__history-pagination" aria-label="Appointment history pages">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading}>
                <ChevronLeft size={16} /> Previous
              </button>
              <span>Page {pagination.page} of {pagination.totalPages}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))} disabled={page >= pagination.totalPages || loading}>
                Next <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

export default AppointmentHistory;
