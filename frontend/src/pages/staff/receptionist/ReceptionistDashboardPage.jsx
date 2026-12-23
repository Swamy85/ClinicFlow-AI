import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ListOrdered,
  RefreshCw,
  UserPlus,
  UsersRound,
} from "lucide-react";

import { getReceptionistDashboard } from "../../../services/receptionistService";
import { getReceptionistNavigation } from "../../../config/staffNavigation";
import {
  AppointmentStatusBadge,
  ReceptionistEmpty,
  ReceptionistError,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import {
  formatAppointmentTime,
  formatDateTime,
  patientDisplayName,
} from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

function ReceptionistDashboardPage() {
  const { profile, permissions } = useOutletContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    getReceptionistDashboard()
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch(() => {
        if (isCurrent) setError(true);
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
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const stats = data?.stats;
  const quickLinks = getReceptionistNavigation(permissions);
  const firstName = profile?.fullName?.trim().split(/\s+/)[0] || "there";

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Front desk overview"
        title={`Welcome, ${firstName}`}
        subtitle={`${data?.date || "Today"} · Administrative activity for the reception desk.`}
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
      </ReceptionistHeader>

      {loading ? (
        <ReceptionistLoading label="Loading the front desk overview…" />
      ) : error ? (
        <ReceptionistError
          title="We couldn’t load the reception desk"
          onRetry={retry}
        />
      ) : (
        <>
          <div className="staff-grid receptionist-stats">
            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--green">
                <CalendarDays size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Today’s appointments</p>
              <p className="staff-stat__value">{stats?.todayAppointments ?? 0}</p>
              <p className="staff-stat__hint">Scheduled for today</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--blue">
                <UserPlus size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Registered today</p>
              <p className="staff-stat__value">{stats?.registeredToday ?? 0}</p>
              <p className="staff-stat__hint">New patient accounts</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon">
                <CheckCircle2 size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Checked in today</p>
              <p className="staff-stat__value">{stats?.checkedInToday ?? 0}</p>
              <p className="staff-stat__hint">Patients confirmed on arrival</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--amber">
                <ListOrdered size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Waiting queue</p>
              <p className="staff-stat__value">{stats?.waiting ?? 0}</p>
              <p className="staff-stat__hint">Active queue entries</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--rose">
                <CalendarClock size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Upcoming</p>
              <p className="staff-stat__value">{stats?.upcoming ?? 0}</p>
              <p className="staff-stat__hint">Future pending or confirmed visits</p>
            </article>
          </div>

          <div className="staff-grid staff-grid--two">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Today’s appointments</h3>
                  <p className="staff-panel__subtitle">
                    Administrative view of scheduled visits.
                  </p>
                </div>
                <Link
                  className="staff-panel__link"
                  to="/staff/receptionist/check-in"
                >
                  Check-in
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.todayAppointments?.length ? (
                <ul className="receptionist-appointment-list">
                  {data.todayAppointments.map((appointment) => (
                    <li
                      className="receptionist-appointment-list__item"
                      key={appointment.id}
                    >
                      <div className="receptionist-appointment-list__time">
                        <Clock3 size={14} aria-hidden="true" />
                        <strong>
                          {formatAppointmentTime(
                            appointment.scheduledAt,
                            data.timezone
                          )}
                        </strong>
                      </div>
                      <div className="receptionist-appointment-list__main">
                        <strong>
                          {patientDisplayName(appointment.patient)}
                        </strong>
                        <span>
                          {appointment.doctor?.name
                            ? `Dr. ${appointment.doctor.name}`
                            : "Doctor unavailable"}
                          {appointment.doctor?.designation
                            ? ` · ${appointment.doctor.designation}`
                            : ""}
                        </span>
                      </div>
                      <div className="receptionist-appointment-list__meta">
                        <AppointmentStatusBadge status={appointment.status} />
                        {appointment.checkedInAt && (
                          <span className="receptionist-meta-pill">
                            Checked in
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <ReceptionistEmpty
                  title="No appointments today"
                  description="New bookings for today will appear here."
                />
              )}
            </section>

            <div className="staff-stack">
              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">Quick actions</h3>
                    <p className="staff-panel__subtitle">
                      Front desk workflows available to you.
                    </p>
                  </div>
                </div>
                <div className="receptionist-quick-grid">
                  {quickLinks
                    .filter((item) => item.id !== "receptionist-dashboard")
                    .map(({ id, label, path, Icon }) => (
                      <Link
                        className="receptionist-quick-action"
                        to={path}
                        key={id}
                      >
                        <Icon size={17} aria-hidden="true" />
                        <span>{label}</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    ))}
                </div>
              </section>

              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">Recent activity</h3>
                    <p className="staff-panel__subtitle">
                      Your latest administrative actions.
                    </p>
                  </div>
                  <Link className="staff-panel__link" to="/staff/activity">
                    History
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>

                {data?.recentActivity?.length ? (
                  <ul className="staff-list">
                    {data.recentActivity.map((activity) => (
                      <li className="staff-list__item" key={activity.id}>
                        <span className="staff-list__icon">
                          <UsersRound size={16} aria-hidden="true" />
                        </span>
                        <div className="staff-list__main">
                          <p className="staff-list__title">
                            {activity.description}
                          </p>
                          <p className="staff-list__meta">
                            {formatDateTime(activity.createdAt)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ReceptionistEmpty
                    title="No activity yet"
                    description="Registration, booking, check-in, queue and communication actions will be recorded here."
                  />
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default ReceptionistDashboardPage;
