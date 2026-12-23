import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CalendarClock,
  CircleCheckBig,
  ClipboardList,
  ListChecks,
  RefreshCw,
  TriangleAlert,
  UserRoundCheck,
  UsersRound,
} from "lucide-react";

import { getCoordinatorDashboard } from "../../../services/coordinatorService";
import {
  AppointmentStatusBadge,
  CoordinatorEmpty,
  CoordinatorError,
  CoordinatorHeader,
  CoordinatorLoading,
  QueueStatusBadge,
} from "./CoordinatorComponents";
import {
  formatDateTime,
  formatTime,
  getApiError,
  personName,
} from "./coordinatorUtils";
import "../StaffPages.css";
import "./CoordinatorPages.css";

function CoordinatorDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getCoordinatorDashboard()
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load the coordinator dashboard.",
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
  }, [retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const stats = data?.stats || {};
  const departments = data?.departments || [];
  const appointments = data?.todayAppointments || [];
  const activity = data?.recentTaskActivity || [];

  return (
    <div className="staff-page">
      <CoordinatorHeader
        eyebrow="Clinic coordination"
        title="Daily operations overview"
        subtitle="Monitor appointment flow, department workload and outstanding coordination tasks."
      >
        <Link
          className="staff-button staff-button--primary"
          to="/staff/coordinator/tasks"
        >
          <ListChecks size={14} aria-hidden="true" />
          Open task board
        </Link>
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

      {loading ? (
        <CoordinatorLoading label="Loading daily operations overview..." />
      ) : error ? (
        <CoordinatorError
          title="We could not load the coordinator dashboard"
          description={error}
          onRetry={retry}
        />
      ) : (
        <>
          <section
            className="staff-grid staff-grid--stats"
            aria-label="Operational metrics"
          >
            <Link
              className="staff-stat coord-stat-link"
              to="/staff/coordinator/appointment-flow"
            >
              <span className="staff-stat__icon staff-stat__icon--blue">
                <CalendarClock size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Today&rsquo;s appointments</span>
              <strong className="staff-stat__value">
                {stats.todayAppointments ?? 0}
              </strong>
              <span className="staff-stat__hint">Scheduled, excluding cancelled</span>
            </Link>
            <Link
              className="staff-stat coord-stat-link"
              to="/staff/coordinator/appointment-flow"
            >
              <span className="staff-stat__icon staff-stat__icon--green">
                <UserRoundCheck size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Checked in today</span>
              <strong className="staff-stat__value">
                {stats.checkedInToday ?? 0}
              </strong>
              <span className="staff-stat__hint">Patients triaged at reception</span>
            </Link>
            <Link
              className="staff-stat coord-stat-link"
              to="/staff/coordinator/appointment-flow"
            >
              <span className="staff-stat__icon staff-stat__icon--amber">
                <UsersRound size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Active queue</span>
              <strong className="staff-stat__value">
                {stats.activeQueue ?? 0}
              </strong>
              <span className="staff-stat__hint">Waiting, called or in consultation</span>
            </Link>
            <Link
              className="staff-stat coord-stat-link"
              to="/staff/coordinator/tasks"
            >
              <span className="staff-stat__icon staff-stat__icon--blue">
                <ClipboardList size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Open tasks</span>
              <strong className="staff-stat__value">
                {stats.openTasks ?? 0}
              </strong>
              <span className="staff-stat__hint">
                {stats.pendingTasks ?? 0} pending · {stats.inProgressTasks ?? 0} in progress
              </span>
            </Link>
            <Link
              className="staff-stat coord-stat-link"
              to="/staff/coordinator/tasks?overdue=true"
            >
              <span className="staff-stat__icon staff-stat__icon--rose">
                <TriangleAlert size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Overdue tasks</span>
              <strong className="staff-stat__value">
                {stats.overdueTasks ?? 0}
              </strong>
              <span className="staff-stat__hint">Past due and still open</span>
            </Link>
            <Link
              className="staff-stat coord-stat-link"
              to="/staff/coordinator/tasks?status=completed"
            >
              <span className="staff-stat__icon staff-stat__icon--green">
                <CircleCheckBig size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Completed today</span>
              <strong className="staff-stat__value">
                {stats.completedTasksToday ?? 0}
              </strong>
              <span className="staff-stat__hint">Coordination tasks closed</span>
            </Link>
          </section>

          <section className="staff-panel" aria-labelledby="coord-departments-heading">
            <div className="staff-panel__header">
              <h3 className="staff-panel__title" id="coord-departments-heading">
                Department workload
                <small>
                  {stats.activeStaff ?? 0} active staff across{" "}
                  {stats.departments ?? 0} departments
                </small>
              </h3>
              <Link className="staff-panel__link" to="/staff/coordinator/departments">
                View departments
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {departments.length === 0 ? (
              <CoordinatorEmpty
                title="No departments available"
                description="Department summaries appear once staff accounts exist."
              />
            ) : (
              <div className="coord-department-grid">
                {departments.map((department) => (
                  <article className="coord-department-card" key={department.key}>
                    <div className="coord-department-card__head">
                      <span className="coord-department-card__icon">
                        <Building2 size={17} aria-hidden="true" />
                      </span>
                      <div>
                        <strong>{department.label}</strong>
                        <small>{department.staffCount} active staff</small>
                      </div>
                    </div>
                    <dl className="coord-department-card__metrics">
                      <div>
                        <dt>Open</dt>
                        <dd>{department.openTasks}</dd>
                      </div>
                      <div>
                        <dt>Overdue</dt>
                        <dd
                          className={
                            department.overdueTasks > 0 ? "is-overdue" : undefined
                          }
                        >
                          {department.overdueTasks}
                        </dd>
                      </div>
                      <div>
                        <dt>Completed today</dt>
                        <dd>{department.completedInRange}</dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </section>

          <div className="staff-grid staff-grid--halves">
            <section className="staff-panel" aria-labelledby="coord-appointments-heading">
              <div className="staff-panel__header">
                <h3 className="staff-panel__title" id="coord-appointments-heading">
                  Today&rsquo;s appointment flow
                  <small>Read-only view of scheduled appointments</small>
                </h3>
                <Link
                  className="staff-panel__link"
                  to="/staff/coordinator/appointment-flow"
                >
                  Monitor flow
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {appointments.length === 0 ? (
                <CoordinatorEmpty
                  title="No appointments today"
                  description="Scheduled appointments will appear here as the day begins."
                />
              ) : (
                <div className="coord-table-wrap">
                  <table className="coord-table">
                    <thead>
                      <tr>
                        <th scope="col">Time</th>
                        <th scope="col">Patient</th>
                        <th scope="col">Doctor</th>
                        <th scope="col">Status</th>
                        <th scope="col">Queue</th>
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
                            <AppointmentStatusBadge status={appointment.status} />
                          </td>
                          <td>
                            {appointment.queue ? (
                              <QueueStatusBadge status={appointment.queue.status} />
                            ) : (
                              <span className="coord-muted">Not checked in</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="staff-panel" aria-labelledby="coord-activity-heading">
              <div className="staff-panel__header">
                <h3 className="staff-panel__title" id="coord-activity-heading">
                  Recent task activity
                  <small>Latest coordination actions</small>
                </h3>
                <Link className="staff-panel__link" to="/staff/coordinator/tasks">
                  View tasks
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {activity.length === 0 ? (
                <CoordinatorEmpty
                  title="No task activity yet"
                  description="Assign a coordination task to start building activity history."
                />
              ) : (
                <ul className="coord-activity">
                  {activity.map((item) => (
                    <li key={item.id} className="coord-activity__item">
                      <span className="coord-activity__marker" aria-hidden="true">
                        <CalendarCheck size={14} />
                      </span>
                      <div>
                        <p className="coord-activity__description">
                          {item.description}
                        </p>
                        <p className="coord-activity__meta">
                          {personName(item.actor, "Staff")} ·{" "}
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="staff-panel coord-readonly-panel">
            <div>
              <strong>Monitoring only</strong>
              <p>
                Appointment and queue changes remain with reception, nursing and
                clinical teams. Coordinators observe flow and assign operational
                tasks without altering clinical records.
              </p>
            </div>
            <span className="staff-badge staff-badge--neutral">Read only</span>
          </section>
        </>
      )}
    </div>
  );
}

export default CoordinatorDashboardPage;
