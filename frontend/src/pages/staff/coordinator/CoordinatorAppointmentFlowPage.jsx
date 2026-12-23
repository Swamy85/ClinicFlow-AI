import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import { getCoordinatorAppointmentFlow } from "../../../services/coordinatorService";
import {
  AppointmentStatusBadge,
  CoordinatorEmpty,
  CoordinatorError,
  CoordinatorHeader,
  CoordinatorLoading,
  CoordinatorNotice,
  Pagination,
  QueueStatusBadge,
} from "./CoordinatorComponents";
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_TYPE_LABELS,
  formatDateOnly,
  formatTime,
  getApiError,
  labelFor,
  personName,
  todayDateInput,
} from "./coordinatorUtils";
import "../StaffPages.css";
import "./CoordinatorPages.css";

const STATUS_OPTIONS = Object.entries(APPOINTMENT_STATUS_LABELS).map(
  ([value, label]) => ({ value, label }),
);

function CoordinatorAppointmentFlowPage() {
  const [dateInput, setDateInput] = useState(todayDateInput());
  const [statusInput, setStatusInput] = useState("");
  const [query, setQuery] = useState({
    date: todayDateInput(),
    status: "",
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getCoordinatorAppointmentFlow({ ...query, page, limit: 20 })
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load appointment flow data.",
            ),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [query, page, retryKey]);

  const applyFilters = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery({ date: dateInput, status: statusInput });
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const stats = data?.stats || {};
  const appointments = data?.appointments || [];

  return (
    <div className="staff-page">
      <CoordinatorHeader
        eyebrow="Clinic coordination"
        title="Appointment flow monitoring"
        subtitle="Read-only view of appointment and queue states for a clinic day. Reception and clinical teams remain responsible for all operational updates."
      >
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retry}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </CoordinatorHeader>

      <CoordinatorNotice tone="info">
        Monitoring only — this workspace cannot change appointment status, queue
        position, clinical notes or prescriptions.
      </CoordinatorNotice>

      <section className="staff-panel coord-filter-panel" aria-label="Appointment flow filters">
        <form className="coord-filter-row" onSubmit={applyFilters}>
          <label className="coord-compact-field">
            <span>Clinic date</span>
            <input
              className="staff-input"
              type="date"
              value={dateInput}
              onChange={(event) => setDateInput(event.target.value)}
            />
          </label>
          <label className="coord-compact-field">
            <span>Appointment status</span>
            <select
              className="staff-input"
              value={statusInput}
              onChange={(event) => setStatusInput(event.target.value)}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="staff-button staff-button--secondary">
            Apply filters
          </button>
          <button
            type="button"
            className="staff-button staff-button--ghost"
            onClick={() => {
              const today = todayDateInput();
              setDateInput(today);
              setStatusInput("");
              setPage(1);
              setQuery({ date: today, status: "" });
            }}
          >
            Today
          </button>
        </form>
      </section>

      {loading ? (
        <CoordinatorLoading label="Loading appointment flow..." />
      ) : error ? (
        <CoordinatorError
          title="We could not load appointment flow"
          description={error}
          onRetry={retry}
        />
      ) : (
        <>
          <section
            className="staff-grid staff-grid--stats"
            aria-label="Appointment flow metrics"
          >
            <div className="staff-stat">
              <span className="staff-stat__label">Appointments</span>
              <strong className="staff-stat__value">
                {stats.scheduled ?? 0}
              </strong>
              <span className="staff-stat__hint">All appointments for this day</span>
            </div>
            <div className="staff-stat">
              <span className="staff-stat__label">Checked in</span>
              <strong className="staff-stat__value">
                {stats.checkedIn ?? 0}
              </strong>
              <span className="staff-stat__hint">Reception check-ins</span>
            </div>
            <div className="staff-stat">
              <span className="staff-stat__label">Active queue</span>
              <strong className="staff-stat__value">
                {stats.activeQueue ?? 0}
              </strong>
              <span className="staff-stat__hint">
                Waiting, called or in consultation
              </span>
            </div>
            <div className="staff-stat">
              <span className="staff-stat__label">Completed</span>
              <strong className="staff-stat__value">
                {stats.completed ?? 0}
              </strong>
              <span className="staff-stat__hint">Consultations completed</span>
            </div>
            <div className="staff-stat">
              <span className="staff-stat__label">Cancelled</span>
              <strong className="staff-stat__value">
                {stats.cancelled ?? 0}
              </strong>
              <span className="staff-stat__hint">Appointment cancellations</span>
            </div>
            <div className="staff-stat">
              <span className="staff-stat__label">No show</span>
              <strong className="staff-stat__value">{stats.noShow ?? 0}</strong>
              <span className="staff-stat__hint">Recorded no-shows</span>
            </div>
          </section>

          <section className="staff-panel staff-panel--flush">
            <div className="staff-panel__header coord-panel-header">
              <h3 className="staff-panel__title">
                Appointments
                <small>
                  {formatDateOnly(data?.date)} · showing {appointments.length} of{" "}
                  {data?.pagination?.total ?? 0} appointments
                </small>
              </h3>
            </div>

            {appointments.length === 0 ? (
              <CoordinatorEmpty
                title="No appointments for this selection"
                description="Choose another date or clear the status filter."
              />
            ) : (
              <>
                <div className="coord-table-wrap">
                  <table className="coord-table">
                    <thead>
                      <tr>
                        <th scope="col">Time</th>
                        <th scope="col">Patient</th>
                        <th scope="col">Doctor</th>
                        <th scope="col">Type</th>
                        <th scope="col">Appointment</th>
                        <th scope="col">Queue</th>
                        <th scope="col">Checked in</th>
                      </tr>
                    </thead>
                    <tbody>
                      {appointments.map((appointment) => (
                        <tr key={appointment.id}>
                          <td className="coord-nowrap">
                            {formatTime(appointment.scheduledAt) || "—"}
                          </td>
                          <td>{personName(appointment.patient, "Patient")}</td>
                          <td>{personName(appointment.doctor, "Doctor")}</td>
                          <td>
                            {labelFor(
                              APPOINTMENT_TYPE_LABELS,
                              appointment.type,
                            )}
                          </td>
                          <td>
                            <AppointmentStatusBadge
                              status={appointment.status}
                            />
                          </td>
                          <td>
                            {appointment.queue ? (
                              <QueueStatusBadge
                                status={appointment.queue.status}
                              />
                            ) : (
                              <span className="coord-muted">Not in queue</span>
                            )}
                          </td>
                          <td className="coord-nowrap">
                            {appointment.checkedInAt
                              ? formatTime(appointment.checkedInAt)
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  pagination={data?.pagination}
                  onPageChange={setPage}
                  label="appointments"
                />
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default CoordinatorAppointmentFlowPage;
