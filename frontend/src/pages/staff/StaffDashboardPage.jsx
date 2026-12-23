import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  History,
  ListChecks,
  RefreshCw,
  Sparkles,
  Timer,
} from "lucide-react";

import { getStaffDashboard } from "../../services/staffService";
import {
  addLocalDays,
  formatActivityCategory,
  formatStaffDate,
  formatStaffDateTime,
  formatStaffDay,
  formatStaffPriority,
  formatStaffStatus,
  formatStaffTime,
  startOfLocalDay,
} from "../../utils/staff";

const greetingForHour = (hour) => {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

const statusBadgeClass = (status) =>
  `staff-badge staff-badge--${status.replaceAll("_", "-")}`;

const EmptySection = ({ icon: Icon, title, description }) => (
  <div className="staff-empty">
    <span className="staff-empty__icon">
      <Icon size={18} aria-hidden="true" />
    </span>
    <strong>{title}</strong>
    <p>{description}</p>
  </div>
);

function StaffDashboardPage() {
  const { profile } = useOutletContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    const from = startOfLocalDay();
    const to = addLocalDays(from, 1);

    getStaffDashboard({ from, to })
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

  const refreshDashboard = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const firstName = profile?.fullName?.trim().split(/\s+/)[0] || "there";
  const now = new Date();
  const stats = data?.stats;

  return (
    <div className="staff-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">Daily overview</p>
          <h2 className="staff-page__title">
            {greetingForHour(now.getHours())}, {firstName}
          </h2>
          <p className="staff-page__subtitle">
            {formatStaffDay(now)} · Here is your shared staff workspace for{" "}
            {profile?.designationLabel || "today"}.
          </p>
        </div>
        <div className="staff-week-nav">
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={refreshDashboard}
            disabled={loading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {loading ? (
        <section className="staff-panel staff-state" role="status">
          <span className="staff-spinner" aria-hidden="true" />
          <p>Loading your daily overview…</p>
        </section>
      ) : error ? (
        <section className="staff-panel staff-state staff-state--error" role="alert">
          <strong>We couldn’t load your overview</strong>
          <p>Please check your connection and try again.</p>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={refreshDashboard}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        </section>
      ) : (
        <>
          <div className="staff-grid staff-grid--stats">
            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--amber">
                <ListChecks size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Pending tasks</p>
              <p className="staff-stat__value">{stats?.pending ?? 0}</p>
              <p className="staff-stat__hint">Waiting to be started</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--blue">
                <Timer size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">In progress</p>
              <p className="staff-stat__value">{stats?.inProgress ?? 0}</p>
              <p className="staff-stat__hint">Currently being worked on</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--green">
                <CheckCircle2 size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Completed today</p>
              <p className="staff-stat__value">{stats?.completedToday ?? 0}</p>
              <p className="staff-stat__hint">
                {stats?.completed ?? 0} completed overall
              </p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--rose">
                <CalendarClock size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Due today</p>
              <p className="staff-stat__value">{stats?.dueToday ?? 0}</p>
              <p className="staff-stat__hint">
                {stats?.upcoming ?? 0} scheduled later
              </p>
            </article>
          </div>

          <div className="staff-grid staff-grid--two">
            <div className="staff-stack">
              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">
                      Today’s work
                      <small>{formatStaffDate(now)}</small>
                    </h3>
                    <p className="staff-panel__subtitle">
                      Tasks assigned to you that are due today.
                    </p>
                  </div>
                  <Link className="staff-panel__link" to="/staff/tasks">
                    All tasks
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>

                {data?.todayTasks?.length ? (
                  <ul className="staff-list">
                    {data.todayTasks.map((task) => (
                      <li className="staff-list__item" key={task.id}>
                        <span className="staff-list__icon">
                          <ClipboardList size={16} aria-hidden="true" />
                        </span>
                        <div className="staff-list__main">
                          <p className="staff-list__title">{task.title}</p>
                          {task.description && (
                            <p className="staff-list__description">
                              {task.description}
                            </p>
                          )}
                          <p className="staff-list__meta">
                            <span className={statusBadgeClass(task.status)}>
                              {formatStaffStatus(task.status)}
                            </span>
                            <span className={`staff-badge staff-badge--${task.priority}`}>
                              {formatStaffPriority(task.priority)} priority
                            </span>
                            <span>
                              <Clock3 size={11} aria-hidden="true" />{" "}
                              {formatStaffTime(task.dueAt) || "No due time"}
                            </span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptySection
                    icon={CalendarDays}
                    title="Nothing due today"
                    description="You have no tasks scheduled for today. New assignments will appear here."
                  />
                )}
              </section>

              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">Coming up</h3>
                    <p className="staff-panel__subtitle">
                      Your next open tasks scheduled after today.
                    </p>
                  </div>
                  <Link className="staff-panel__link" to="/staff/schedule">
                    Schedule
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>

                {data?.upcomingTasks?.length ? (
                  <ul className="staff-list">
                    {data.upcomingTasks.map((task) => (
                      <li className="staff-list__item" key={task.id}>
                        <span className="staff-list__icon">
                          <CalendarClock size={16} aria-hidden="true" />
                        </span>
                        <div className="staff-list__main">
                          <p className="staff-list__title">{task.title}</p>
                          <p className="staff-list__meta">
                            <span>{formatStaffDateTime(task.dueAt)}</span>
                            <span className={statusBadgeClass(task.status)}>
                              {formatStaffStatus(task.status)}
                            </span>
                            <span className={`staff-badge staff-badge--${task.priority}`}>
                              {formatStaffPriority(task.priority)}
                            </span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptySection
                    icon={CalendarClock}
                    title="No upcoming tasks"
                    description="Open tasks with a future due date will show up here."
                  />
                )}
              </section>
            </div>

            <div className="staff-stack">
              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">
                      Notifications
                      {data?.unreadNotificationCount > 0 && (
                        <small>{data.unreadNotificationCount} unread</small>
                      )}
                    </h3>
                    <p className="staff-panel__subtitle">
                      Recent updates delivered to your account.
                    </p>
                  </div>
                  <Link className="staff-panel__link" to="/staff/notifications">
                    View all
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>

                {data?.recentNotifications?.length ? (
                  <ul className="staff-list">
                    {data.recentNotifications.map((notification) => (
                      <li
                        className={`staff-list__item${
                          notification.readAt ? "" : " staff-list__item--unread"
                        }`}
                        key={notification.id}
                      >
                        <span className="staff-list__icon">
                          <Bell size={16} aria-hidden="true" />
                        </span>
                        <div className="staff-list__main">
                          <p className="staff-list__title">
                            {notification.title}
                          </p>
                          <p className="staff-list__description">
                            {notification.message}
                          </p>
                          <p className="staff-list__meta">
                            {formatStaffDateTime(notification.createdAt)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptySection
                    icon={Bell}
                    title="No notifications"
                    description="You have no staff notifications right now."
                  />
                )}
              </section>

              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">Recent activity</h3>
                    <p className="staff-panel__subtitle">
                      A read-only record of your recent staff actions.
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
                          <History size={16} aria-hidden="true" />
                        </span>
                        <div className="staff-list__main">
                          <p className="staff-list__title">
                            {activity.description}
                          </p>
                          <p className="staff-list__meta">
                            <span
                              className={`staff-badge staff-badge--${activity.category}`}
                            >
                              {formatActivityCategory(activity.category)}
                            </span>
                            <span>
                              {formatStaffDateTime(activity.createdAt)}
                            </span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptySection
                    icon={History}
                    title="No activity yet"
                    description="Your profile updates and task changes will be recorded here."
                  />
                )}
              </section>

              <section className="staff-panel">
                <div className="staff-panel__header">
                  <div>
                    <h3 className="staff-panel__title">Quick links</h3>
                    <p className="staff-panel__subtitle">
                      Jump to your shared staff tools.
                    </p>
                  </div>
                </div>
                <div className="staff-quick-links">
                  <Link className="staff-quick-link" to="/staff/tasks">
                    <ListChecks size={16} aria-hidden="true" />
                    Manage assigned tasks
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  <Link className="staff-quick-link" to="/staff/schedule">
                    <CalendarDays size={16} aria-hidden="true" />
                    Review this week’s schedule
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  <Link className="staff-quick-link" to="/staff/profile">
                    <Sparkles size={16} aria-hidden="true" />
                    Update your profile
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
                {!loading && data ? (
                  <p className="staff-help" style={{ marginTop: 12 }}>
                    <Clock3 size={11} aria-hidden="true" /> Last updated{" "}
                    {formatStaffDateTime(data.generatedAt)}
                  </p>
                ) : null}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default StaffDashboardPage;
