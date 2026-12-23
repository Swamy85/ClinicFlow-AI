import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Globe2,
  RefreshCw,
  SearchX,
  Stethoscope,
} from "lucide-react";
import { Link } from "react-router-dom";

import { getAppointments } from "../../../services/doctorAppointmentService";
import {
  APPOINTMENT_STATUS_OPTIONS,
  formatShortDateTime,
  statusClass,
  statusLabel,
  typeLabel,
} from "./appointmentUtils";
import "./DoctorAppointmentsPage.css";

const PAGE_SIZE = 10;

function DoctorAppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [timezone, setTimezone] = useState("UTC");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    getAppointments(
      {
        page,
        limit: PAGE_SIZE,
        status: statusFilter === "all" ? undefined : statusFilter,
        date: dateFilter || undefined,
      },
      { signal: controller.signal }
    )
      .then((data) => {
        if (!Array.isArray(data?.appointments)) {
          throw new Error("The appointments response was incomplete.");
        }
        setAppointments(data.appointments);
        setPagination(data.pagination || null);
        setTimezone(data.timezone || "UTC");
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          requestError.response?.data?.message ||
            "We couldn't load your appointments. Please try again."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, statusFilter, dateFilter, refreshKey]);

  const updateStatus = (value) => {
    setLoading(true);
    setError("");
    setStatusFilter(value);
    setPage(1);
  };
  const updateDate = (value) => {
    setLoading(true);
    setError("");
    setDateFilter(value);
    setPage(1);
  };
  const refresh = () => {
    setLoading(true);
    setError("");
    setRefreshKey((key) => key + 1);
  };
  const resetFilters = () => {
    setLoading(true);
    setError("");
    setStatusFilter("all");
    setDateFilter("");
    setPage(1);
  };
  const changePage = (nextPage) => {
    setLoading(true);
    setError("");
    setPage(nextPage);
  };

  const hasFilters = statusFilter !== "all" || Boolean(dateFilter);
  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 1;

  return (
    <main className="doctor-appointments" aria-labelledby="doctor-appointments-title">
      <header className="doctor-appointments__intro">
        <div>
          <span className="doctor-appointments__eyebrow">APPOINTMENT MANAGEMENT</span>
          <h2 id="doctor-appointments-title">Your appointments</h2>
          <p>
            Review every appointment assigned to you, open visit details, and manage
            confirmations, cancellations, completion, and no-show records.
          </p>
        </div>
        <div className="doctor-appointments__intro-meta">
          <span className="doctor-appointments__meta-chip">
            <Globe2 size={14} aria-hidden="true" />
            {timezone}
          </span>
          <button
            type="button"
            className="doctor-appointments__button is-secondary"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw size={16} aria-hidden="true" className={loading ? "is-spinning" : ""} />
            Refresh
          </button>
        </div>
      </header>

      <section className="doctor-appointments__toolbar" aria-label="Appointment filters">
        <div className="doctor-appointments__filter-group">
          <span className="doctor-appointments__filter-label">Status</span>
          <div className="doctor-appointments__status-filter" role="group" aria-label="Filter by appointment status">
            {APPOINTMENT_STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={statusFilter === option.value ? "is-active" : ""}
                aria-pressed={statusFilter === option.value}
                onClick={() => updateStatus(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="doctor-appointments__date-filter">
          <label htmlFor="doctor-appointment-date">
            <CalendarDays size={15} aria-hidden="true" />
            Date in {timezone}
          </label>
          <div>
            <input
              id="doctor-appointment-date"
              type="date"
              value={dateFilter}
              onChange={(event) => updateDate(event.target.value)}
            />
            {dateFilter && (
              <button
                type="button"
                className="doctor-appointments__clear-date"
                onClick={() => updateDate("")}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="doctor-appointments__panel" aria-live="polite" aria-busy={loading}>
        <div className="doctor-appointments__panel-heading">
          <div>
            <span className="doctor-appointments__eyebrow">SCHEDULE</span>
            <h3>
              {statusFilter === "all" ? "All appointments" : `${statusLabel(statusFilter)} appointments`}
            </h3>
          </div>
          {!loading && !error && (
            <span className="doctor-appointments__count">
              {total} {total === 1 ? "appointment" : "appointments"}
            </span>
          )}
        </div>

        {loading ? (
          <div className="doctor-appointments__state" role="status">
            <span className="doctor-appointments__spinner" aria-hidden="true" />
            <p>Loading your appointments…</p>
          </div>
        ) : error ? (
          <div className="doctor-appointments__state is-error" role="alert">
            <SearchX size={25} aria-hidden="true" />
            <strong>Unable to load appointments</strong>
            <p>{error}</p>
            <button type="button" className="doctor-appointments__button is-primary" onClick={refresh}>
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : appointments.length === 0 ? (
          <div className="doctor-appointments__state is-empty">
            <span className="doctor-appointments__state-icon">
              <CalendarPlus size={24} aria-hidden="true" />
            </span>
            <strong>No appointments found</strong>
            <p>
              {hasFilters
                ? "No appointments match the selected status and date. Try clearing the filters."
                : "New patient bookings assigned to you will appear here."}
            </p>
            {hasFilters && (
              <button type="button" className="doctor-appointments__button is-secondary" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="doctor-appointments__list">
            {appointments.map((appointment) => (
              <article className="doctor-appointments__card" key={appointment.id}>
                <div className="doctor-appointments__card-main">
                  <span className="doctor-appointments__avatar" aria-hidden="true">
                    {(appointment.patientName || "P").trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="doctor-appointments__card-copy">
                    <div className="doctor-appointments__card-title">
                      <h4>{appointment.patientName}</h4>
                      <span className={`doctor-appointments__status ${statusClass(appointment.status)}`}>
                        {statusLabel(appointment.status)}
                      </span>
                    </div>
                    <p className="doctor-appointments__when">
                      <CalendarDays size={15} aria-hidden="true" />
                      {formatShortDateTime(appointment.scheduledAt, timezone)}
                      <span className="doctor-appointments__separator" aria-hidden="true">·</span>
                      <Clock3 size={15} aria-hidden="true" />
                      {appointment.durationMinutes} min
                      <span className="doctor-appointments__separator" aria-hidden="true">·</span>
                      <Stethoscope size={15} aria-hidden="true" />
                      {typeLabel(appointment.type)}
                    </p>
                    {appointment.reason && (
                      <p className="doctor-appointments__reason">
                        <strong>Reason:</strong> {appointment.reason}
                      </p>
                    )}
                  </div>
                </div>
                <div className="doctor-appointments__card-actions">
                  <Link
                    className="doctor-appointments__details-link"
                    to={`/doctor/appointments/${encodeURIComponent(appointment.id)}`}
                  >
                    View details
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                  {["pending", "confirmed", "completed"].includes(appointment.status) && (
                    <Link
                      className="doctor-appointments__consultation-link"
                      to={`/doctor/appointments/${encodeURIComponent(appointment.id)}/consultation`}
                    >
                      <ClipboardList size={15} aria-hidden="true" />
                      Consultation
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && totalPages > 1 && (
          <nav className="doctor-appointments__pagination" aria-label="Appointment pages">
            <span>
              Page {pagination?.page || page} of {totalPages}
            </span>
            <div>
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => changePage(Math.max(1, page - 1))}
                disabled={loading || page <= 1}
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next page"
                onClick={() => changePage(Math.min(totalPages, page + 1))}
                disabled={loading || page >= totalPages}
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </nav>
        )}
      </section>
    </main>
  );
}

export default DoctorAppointmentsPage;
