import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  NotebookPen,
  RefreshCw,
  UsersRound,
} from "lucide-react";

import { getNurseDashboard } from "../../../services/nursingService";
import { getNurseNavigation } from "../../../config/staffNavigation";
import {
  NurseEmpty,
  NurseError,
  NurseHeader,
  NurseLoading,
  NursingStatusBadge,
} from "./NurseComponents";
import {
  doctorDisplayName,
  formatAppointmentTime,
  formatDateTime,
  patientDisplayName,
} from "./nurseUtils";
import "../StaffPages.css";
import "./NursePages.css";

function NurseDashboardPage() {
  const { profile, permissions } = useOutletContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    getNurseDashboard()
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
  const quickLinks = getNurseNavigation(permissions);
  const firstName = profile?.fullName?.trim().split(/\s+/)[0] || "there";
  const timezone = data?.timezone;

  return (
    <div className="staff-page">
      <NurseHeader
        eyebrow="Nursing overview"
        title={`Welcome, ${firstName}`}
        subtitle={`${data?.date || "Today"} · Your nursing assignments, vitals and notes at a glance.`}
      >
        <Link
          className="staff-button staff-button--primary"
          to="/staff/nurse/check-in"
        >
          <ClipboardCheck size={14} aria-hidden="true" />
          Nursing check-in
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
      </NurseHeader>

      {loading ? (
        <NurseLoading label="Loading the nursing overview…" />
      ) : error ? (
        <NurseError
          title="We couldn’t load your nursing overview"
          onRetry={retry}
        />
      ) : (
        <>
          <div className="staff-grid nurse-stats">
            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--green">
                <HeartPulse size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Active assignments</p>
              <p className="staff-stat__value">
                {stats?.activeAssignments ?? 0}
              </p>
              <p className="staff-stat__hint">Patients in your nursing care</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--blue">
                <CheckCircle2 size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Checked in today</p>
              <p className="staff-stat__value">{stats?.checkedInToday ?? 0}</p>
              <p className="staff-stat__hint">Nursing check-ins you completed</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon">
                <Activity size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Vitals today</p>
              <p className="staff-stat__value">{stats?.vitalsToday ?? 0}</p>
              <p className="staff-stat__hint">Append-only readings recorded today</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--amber">
                <NotebookPen size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Notes today</p>
              <p className="staff-stat__value">{stats?.notesToday ?? 0}</p>
              <p className="staff-stat__hint">Internal nursing notes created</p>
            </article>
          </div>

          <div className="staff-grid staff-grid--two">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Recent nursing patients</h3>
                  <p className="staff-panel__subtitle">
                    Your latest nursing check-ins and their current stage.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/nurse/patients">
                  All patients
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.recentAssignments?.length ? (
                <ul className="nurse-assignment-list">
                  {data.recentAssignments.map((assignment) => (
                    <li
                      className="nurse-assignment-list__item"
                      key={assignment.id}
                    >
                      <span className="nurse-avatar" aria-hidden="true">
                        {patientDisplayName(assignment.patient)
                          .charAt(0)
                          .toUpperCase() || "P"}
                      </span>
                      <div className="nurse-assignment-list__main">
                        <strong>{patientDisplayName(assignment.patient)}</strong>
                        <span>
                          {assignment.doctor?.name
                            ? `Dr. ${doctorDisplayName(assignment.doctor)}`
                            : "Doctor unavailable"}
                          {" · "}
                          {formatAppointmentTime(
                            assignment.appointment?.scheduledAt,
                            timezone
                          )}
                        </span>
                      </div>
                      <div className="nurse-assignment-list__meta">
                        <NursingStatusBadge status={assignment.status} />
                        {assignment.appointment?.id && (
                          <Link
                            className="staff-panel__link"
                            to={`/staff/nurse/appointments/${assignment.appointment.id}/vitals`}
                          >
                            Open
                            <ArrowRight size={12} aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <NurseEmpty
                  title="No nursing patients yet"
                  description="Patients checked in by reception will appear here after you claim them in the nursing workflow."
                />
              )}
            </section>

            <div className="staff-stack">
              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">Quick actions</h3>
                    <p className="staff-panel__subtitle">
                      Nursing workflows available to you.
                    </p>
                  </div>
                </div>
                <div className="nurse-quick-grid">
                  {quickLinks
                    .filter((item) => item.id !== "nurse-dashboard")
                    .map(({ id, label, path, Icon }) => (
                      <Link className="nurse-quick-action" to={path} key={id}>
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
                      Your latest nursing actions.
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
                            {formatDateTime(activity.createdAt, timezone)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <NurseEmpty
                    title="No activity yet"
                    description="Nursing check-ins, vitals and notes will be recorded here."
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

export default NurseDashboardPage;
