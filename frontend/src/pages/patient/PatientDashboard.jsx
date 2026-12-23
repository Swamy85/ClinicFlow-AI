
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Ban,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  ClipboardList,
  Clock3,
  CreditCard,
  Droplets,
  FileText,
  LayoutDashboard,
  ListChecks,
  Menu,
  Search,
  Stethoscope,
  RefreshCw,
  UserRound,
  X,
} from "lucide-react";

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import api from "../../services/api";
import usePatientNotifications from "../../hooks/usePatientNotifications";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import "./PatientDashboard.css";

const navigationItems = [
  { label: "Overview", icon: LayoutDashboard, href: "/patient/dashboard" },
  { label: "Appointments", icon: CalendarDays, href: "/patient/appointments" },
  { label: "Medical Records", icon: ClipboardList, href: "/patient/medical-records/allergies" },
  { label: "Reports & Prescriptions", icon: FileText, href: "/patient/reports/lab-reports" },
  { label: "Billing", icon: CreditCard, href: "/patient/billing/invoices" },
];

const dashboardStats = [
  {
    label: "Upcoming appointments",
    key: "upcoming",
    description: "Future pending or confirmed visits",
    icon: CalendarDays,
    className: "upcoming",
  },
  {
    label: "Completed appointments",
    key: "completed",
    description: "Visits marked completed",
    icon: BadgeCheck,
    className: "completed",
  },
  {
    label: "Cancelled appointments",
    key: "cancelled",
    description: "Visits marked cancelled",
    icon: Ban,
    className: "cancelled",
  },
  {
    label: "Total appointments",
    key: "total",
    description: "All appointments on your account",
    icon: ListChecks,
    className: "total",
  },
];

const formatAppointmentDate = (date) => {
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "Date unavailable";

  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsedDate);
};

const formatAppointmentTime = (date) => {
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "Time unavailable";

  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(parsedDate);
};

const formatPatientDate = (date) => {
  if (!date) return "Not added";
  const parsedDate = new Date(`${date.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) return "Not added";
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsedDate);
};

const formatAppointmentType = (type) => {
  const types = {
    in_person: "In-person consultation",
    video: "Video consultation",
  };

  return types[type] || "Consultation";
};

const formatAppointmentStatus = (status) => {
  const statuses = {
    pending: "Pending confirmation",
    confirmed: "Confirmed",
  };

  return statuses[status] || status;
};

function PatientDashboard() {
  const { user } = useAuth();

  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentsError, setAppointmentsError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [statistics, setStatistics] = useState(null);
  const [statisticsLoading, setStatisticsLoading] = useState(true);
  const [statisticsError, setStatisticsError] = useState(false);
  const [statisticsRefreshKey, setStatisticsRefreshKey] = useState(0);
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(true);
  const [activitiesError, setActivitiesError] = useState(false);
  const [activitiesRefreshKey, setActivitiesRefreshKey] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const {
    notifications,
    unreadCount,
    loading: notificationsLoading,
    error: notificationsError,
    actionError: notificationActionError,
    pendingNotificationId: markingNotificationId,
    markingAll: markingAllNotifications,
    refresh: refreshNotifications,
    markAsRead: markNotificationAsRead,
    markAllAsRead: markAllNotificationsAsRead,
  } = usePatientNotifications();

  const firstName =
    user?.fullName?.trim().split(/\s+/)[0] || "there";

  const currentHour = new Date().getHours();

  const greeting =
    currentHour < 12
      ? "Good morning"
      : currentHour < 17
        ? "Good afternoon"
        : "Good evening";

  const formattedDate = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  // Retrieve upcoming appointments for the authenticated patient.
  useEffect(() => {
    const controller = new AbortController();

    const fetchUpcomingAppointments = async () => {
      setAppointmentsLoading(true);
      setAppointmentsError("");

      try {
        const response = await api.get("/appointments/upcoming", {
          signal: controller.signal,
        });
        const fetchedAppointments = response.data?.data?.appointments;

        if (!Array.isArray(fetchedAppointments)) {
          throw new Error("Invalid appointments response");
        }

        setAppointments(fetchedAppointments);
      } catch (error) {
        if (controller.signal.aborted) return;

        // Log only non-sensitive diagnostics; keep server details out of the UI.
        console.error("Unable to load appointments", {
          status: error.response?.status,
          code: error.code,
        });
        setAppointments([]);
        setAppointmentsError(
          "We couldn't load your appointments. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) {
          setAppointmentsLoading(false);
        }
      }
    };

    fetchUpcomingAppointments();
    return () => controller.abort();
  }, [refreshKey]);

  // The endpoint returns aggregate values scoped to the authenticated user.
  useEffect(() => {
    const controller = new AbortController();

    const fetchStatistics = async () => {
      setStatisticsLoading(true);
      setStatisticsError(false);

      try {
        const response = await api.get("/appointments/statistics", {
          signal: controller.signal,
        });
        const result = response.data?.data?.statistics;
        const keys = ["upcoming", "completed", "cancelled", "total"];

        if (
          !result ||
          keys.some((key) => !Number.isInteger(result[key]) || result[key] < 0)
        ) {
          throw new Error("Invalid appointment statistics response");
        }

        setStatistics(result);
      } catch (error) {
        if (controller.signal.aborted) return;

        console.error("Unable to load appointment statistics", {
          status: error.response?.status,
          code: error.code,
        });
        setStatistics(null);
        setStatisticsError(true);
      } finally {
        if (!controller.signal.aborted) setStatisticsLoading(false);
      }
    };

    fetchStatistics();
    return () => controller.abort();
  }, [statisticsRefreshKey]);

  // Activity is derived only from appointment creation timestamps.
  useEffect(() => {
    const controller = new AbortController();

    const fetchRecentActivity = async () => {
      setActivitiesLoading(true);
      setActivitiesError(false);

      try {
        const response = await api.get("/appointments/recent-activity", {
          signal: controller.signal,
        });
        const result = response.data?.data?.activities;

        if (!Array.isArray(result)) {
          throw new Error("Invalid recent activity response");
        }

        setActivities(result);
      } catch (error) {
        if (controller.signal.aborted) return;

        console.error("Unable to load recent activity", {
          status: error.response?.status,
          code: error.code,
        });
        setActivities([]);
        setActivitiesError(true);
      } finally {
        if (!controller.signal.aborted) setActivitiesLoading(false);
      }
    };

    fetchRecentActivity();
    return () => controller.abort();
  }, [activitiesRefreshKey]);

  const nextAppointment = appointments[0];
  const visibleActivities = activities.filter(
    (activity) =>
      activity?.type === "appointment_booked" &&
      typeof activity.id === "string"
  );

  const handleAppointmentRetry = () => setRefreshKey((key) => key + 1);

  return (
    <main className="patient-dashboard">
      <aside className={`patient-dashboard__sidebar${menuOpen ? " is-menu-open" : ""}`}>
        <div className="patient-dashboard__sidebar-bar">
          <Link to="/" className="patient-dashboard__brand">
            <span className="patient-dashboard__brand-icon"><Activity size={23} /></span>
            <span><strong>ClinicFlow</strong><small>Patient Portal</small></span>
          </Link>
          <button
            type="button"
            className="patient-dashboard__menu-toggle"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="patient-dashboard-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <div className="patient-dashboard__nav-heading">WORKSPACE</div>
        <nav id="patient-dashboard-navigation" className="patient-dashboard__nav" aria-label="Patient navigation">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const active = item.label === "Overview";
            const className = `patient-dashboard__nav-item ${active ? "is-active" : "is-navigable"}`;
            return <Link key={item.label} to={item.href} onClick={() => setMenuOpen(false)} className={className} aria-current={active ? "page" : undefined}><Icon size={19} /><span>{item.label}</span></Link>;
          })}
        </nav>
        <div className="patient-dashboard__sidebar-bottom">
          <div className="patient-dashboard__help-card">
            <div className="patient-dashboard__help-icon"><Stethoscope size={20} /></div>
            <strong>Patient AI Assistant</strong>
            <p>Get help with questions about using your patient portal.</p>
            <Link to="/patient/ai-assistant">Open assistant <ArrowUpRight size={15} /></Link>
          </div>
        </div>
      </aside>

      <section className="patient-dashboard__main">
        <header className="patient-dashboard__topbar">
          <div>
            <span className="patient-dashboard__portal-label">
              PATIENT PORTAL
            </span>

            <h1>Dashboard</h1>
          </div>

          <PatientPortalHeaderActions />
        </header>

        <div className="patient-dashboard__content">
          {/* Welcome panel */}
          <section className="patient-dashboard__welcome">
            <div className="patient-dashboard__welcome-content">
              <span className="patient-dashboard__eyebrow">
                YOUR HEALTH, OUR PRIORITY
              </span>

              <h2>
                {greeting}, {firstName}!
              </h2>

              <p className="patient-dashboard__welcome-date">
                {formattedDate}
              </p>

              <p>
                Welcome back to ClinicFlow. Stay connected with your
                healthcare journey and take a step towards a healthier life.
              </p>

              <Link
                to="/patient/doctors"
                className="patient-dashboard__welcome-cta"
              >
                <CalendarDays size={17} />
                Book an appointment
                <ArrowUpRight size={16} />
              </Link>
            </div>

            <div className="patient-dashboard__welcome-icon">
              <Activity size={54} strokeWidth={1.3} />
            </div>
          </section>

          {/* Dashboard statistics */}
          <section className="patient-dashboard__stats">
            {dashboardStats.map((stat) => {
              const Icon = stat.icon;
              const value = statisticsLoading || statisticsError
                ? "—"
                : String(statistics[stat.key]).padStart(2, "0");

              return (
                <article
                  className="patient-dashboard__stat-card"
                  key={stat.label}
                >
                  <div
                    className={`patient-dashboard__stat-icon ${stat.className}`}
                  >
                    <Icon size={21} />
                  </div>

                  <p>{stat.label}</p>

                  <strong
                    aria-label={`${stat.label}: ${statisticsLoading || statisticsError ? "unavailable" : statistics[stat.key]}`}
                    aria-live="polite"
                  >
                    {value}
                  </strong>

                  <span>{stat.description}</span>
                </article>
              );
            })}
            {statisticsLoading && (
              <p className="patient-dashboard__stats-message" role="status">
                Loading appointment statistics…
              </p>
            )}
            {statisticsError && !statisticsLoading && (
              <div className="patient-dashboard__stats-message is-error" role="alert">
                <span>We couldn't load appointment statistics.</span>
                <button
                  type="button"
                  className="patient-dashboard__retry-button"
                  onClick={() => setStatisticsRefreshKey((key) => key + 1)}
                >
                  <RefreshCw size={15} />
                  Try again
                </button>
              </div>
            )}
          </section>

          {/* Healthcare overview */}
          <div className="patient-dashboard__section-heading">
            <div>
              <h2>Your healthcare overview</h2>
              <p>
                Keep track of your upcoming healthcare activities.
              </p>
            </div>

            <span className="patient-dashboard__live-label">
              LIVE DATA
            </span>
          </div>

          <section className="patient-dashboard__overview-grid">
            {/* Upcoming appointment card */}
            <article
              id="patient-dashboard-upcoming-appointments"
              className="patient-dashboard__appointment-card"
            >
              <div className="patient-dashboard__card-heading">
                <div>
                  <span className="patient-dashboard__card-eyebrow">
                    NEXT APPOINTMENT
                  </span>

                  <h3>Upcoming visit</h3>
                </div>

                <CalendarDays size={22} />
              </div>

              {appointmentsLoading && (
                <div
                  className="patient-dashboard__appointment-state"
                  role="status"
                >
                  <span className="patient-dashboard__loader" />

                  <strong>Loading appointments...</strong>

                  <p>
                    Fetching your upcoming healthcare visits.
                  </p>
                </div>
              )}

              {!appointmentsLoading && appointmentsError && (
                <div
                  className="patient-dashboard__appointment-state is-error"
                  role="alert"
                >
                  <strong>Unable to load appointments</strong>

                  <p>{appointmentsError}</p>

                  <button
                    type="button"
                    onClick={handleAppointmentRetry}
                    className="patient-dashboard__retry-button"
                  >
                    <RefreshCw size={15} />
                    Try again
                  </button>
                </div>
              )}

              {!appointmentsLoading &&
                !appointmentsError &&
                !nextAppointment && (
                  <div className="patient-dashboard__appointment-state">
                    <div className="patient-dashboard__empty-icon">
                      <CalendarDays size={25} />
                    </div>

                    <strong>No upcoming appointments</strong>

                    <p>
                      You don't have any scheduled visits yet.
                      Book an appointment to get started.
                    </p>

                    <Link
                      to="/patient/doctors"
                      className="patient-dashboard__empty-cta"
                    >
                      Find a doctor
                      <ArrowUpRight size={15} />
                    </Link>
                  </div>
                )}

              {!appointmentsLoading &&
                !appointmentsError &&
                nextAppointment && (
                  <>
                    <div className="patient-dashboard__doctor">
                      <div className="patient-dashboard__doctor-avatar">
                        <Stethoscope size={25} />
                      </div>

                      <div>
                        <strong>
                          {nextAppointment.doctor?.name
                            ? `Dr. ${nextAppointment.doctor.name}`
                            : "Doctor details unavailable"}
                        </strong>

                        <span>
                          {nextAppointment.doctor?.designation ||
                            "Healthcare specialist"}
                        </span>
                      </div>
                    </div>

                    <div className="patient-dashboard__appointment-details">
                      <div>
                        <CalendarDays size={17} />

                        <span>
                          {formatAppointmentDate(
                            nextAppointment.scheduledAt
                          )}
                        </span>
                      </div>

                      <div>
                        <Clock3 size={17} />

                        <span>
                          {formatAppointmentTime(
                            nextAppointment.scheduledAt
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="patient-dashboard__appointment-footer">
                      <span>
                        {formatAppointmentType(nextAppointment.type)}
                      </span>

                      <span
                        className={`patient-dashboard__status status-${nextAppointment.status}`}
                      >
                        {formatAppointmentStatus(
                          nextAppointment.status
                        )}
                      </span>
                    </div>
                  </>
                )}
            </article>

            <article className="patient-dashboard__patient-card">
              <div className="patient-dashboard__card-heading">
                <div>
                  <span className="patient-dashboard__card-eyebrow">YOUR DETAILS</span>
                  <h3>Health profile</h3>
                </div>
                <UserRound size={21} aria-hidden="true" />
              </div>
              <dl className="patient-dashboard__patient-facts">
                <div>
                  <dt><CalendarDays size={15} aria-hidden="true" />Date of birth</dt>
                  <dd>{formatPatientDate(user?.dateOfBirth)}</dd>
                </div>
                <div>
                  <dt><Droplets size={15} aria-hidden="true" />Blood group</dt>
                  <dd>{user?.bloodGroup || "Not added"}</dd>
                </div>
                <div className="is-patient-id">
                  <dt>Patient ID</dt>
                  <dd>{user?.id ? `CF-${String(user.id).toUpperCase()}` : "Unavailable"}</dd>
                </div>
              </dl>
              <Link to="/patient/profile" className="patient-dashboard__patient-profile-link">
                View or edit profile <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </article>

            {/* Quick actions */}
            <article className="patient-dashboard__quick-card">
              <div className="patient-dashboard__card-heading">
                <div>
                  <span className="patient-dashboard__card-eyebrow">
                    QUICK ACTIONS
                  </span>

                  <h3>What would you like to do?</h3>
                </div>

                <Search size={22} />
              </div>

              <Link
                to="/patient/doctors"
                className="patient-dashboard__quick-link"
              >
                <span className="patient-dashboard__quick-icon">
                  <Stethoscope size={19} />
                </span>

                <span>
                <strong>Find doctors</strong>
                <small>Explore doctors and specialties</small>
                </span>

                <ChevronRight size={18} aria-hidden="true" />
              </Link>

              <Link
                to="/patient/appointments#patient-appointments-upcoming"
                className="patient-dashboard__quick-link"
                aria-label="View my upcoming appointments"
              >
                <span className="patient-dashboard__quick-icon">
                  <CalendarDays size={19} aria-hidden="true" />
                </span>

                <span>
                  <strong>My upcoming appointments</strong>
                  <small>Check your next scheduled visit</small>
                </span>

                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </article>
          </section>

          <section
            className="patient-dashboard__activity-card"
            aria-labelledby="patient-dashboard-activity-title"
          >
            <div className="patient-dashboard__card-heading">
              <div>
                <span className="patient-dashboard__card-eyebrow">
                  YOUR LATEST UPDATES
                </span>
                <h3 id="patient-dashboard-activity-title">Recent activity</h3>
              </div>
              <Activity size={22} aria-hidden="true" />
            </div>

            {activitiesLoading && (
              <div className="patient-dashboard__activity-state" role="status">
                <span className="patient-dashboard__loader" />
                <span>Loading recent activity…</span>
              </div>
            )}

            {!activitiesLoading && activitiesError && (
              <div className="patient-dashboard__activity-state is-error" role="alert">
                <span>We couldn't load recent activity.</span>
                <button
                  type="button"
                  className="patient-dashboard__retry-button"
                  onClick={() => setActivitiesRefreshKey((key) => key + 1)}
                >
                  <RefreshCw size={15} />
                  Try again
                </button>
              </div>
            )}

            {!activitiesLoading && !activitiesError && visibleActivities.length === 0 && (
              <div className="patient-dashboard__activity-state">
                <CalendarDays size={22} aria-hidden="true" />
                <span>No recent activity yet.</span>
              </div>
            )}

            {!activitiesLoading && !activitiesError && visibleActivities.length > 0 && (
              <ol className="patient-dashboard__activity-list">
                {visibleActivities.map((activity) => (
                    <li className="patient-dashboard__activity-item" key={activity.id}>
                      <span className="patient-dashboard__activity-icon">
                        <CalendarPlus size={17} aria-hidden="true" />
                      </span>
                      <div className="patient-dashboard__activity-copy">
                        <strong>Appointment booked</strong>
                        <p>
                          {activity.appointment?.doctor?.name
                            ? `Appointment with ${activity.appointment.doctor.name}`
                            : "Your appointment booking was recorded."}
                          {activity.appointment?.scheduledAt && (
                            <> · Visit on {formatAppointmentDate(activity.appointment.scheduledAt)}</>
                          )}
                        </p>
                        <time dateTime={activity.occurredAt}>
                          {formatAppointmentDate(activity.occurredAt)} at {formatAppointmentTime(activity.occurredAt)}
                        </time>
                      </div>
                    </li>
                ))}
              </ol>
            )}
          </section>

          <section
            className="patient-dashboard__notifications-card"
            id="patient-dashboard-notifications"
            aria-labelledby="patient-dashboard-notifications-title"
          >
            <div className="patient-dashboard__card-heading">
              <div>
                <span className="patient-dashboard__card-eyebrow">
                  CLINIC UPDATES
                </span>
                <h3 id="patient-dashboard-notifications-title">Notifications</h3>
                {!notificationsLoading && !notificationsError && (
                  <span className="patient-dashboard__unread-summary" aria-live="polite">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              {unreadCount > 0 && !notificationsLoading && !notificationsError && (
                <button
                  type="button"
                  className="patient-dashboard__mark-all-button"
                  onClick={markAllNotificationsAsRead}
                  disabled={markingAllNotifications || Boolean(markingNotificationId)}
                >
                  {markingAllNotifications ? "Marking…" : "Mark all as read"}
                </button>
              )}
            </div>

            {notificationsLoading && (
              <div className="patient-dashboard__notification-state" role="status">
                <span className="patient-dashboard__loader" />
                <span>Loading notifications…</span>
              </div>
            )}

            {!notificationsLoading && notificationsError && (
              <div className="patient-dashboard__notification-state is-error" role="alert">
                <span>We couldn't load your notifications.</span>
                <button
                  type="button"
                  className="patient-dashboard__retry-button"
                  onClick={() => void refreshNotifications()}
                >
                  <RefreshCw size={15} />
                  Try again
                </button>
              </div>
            )}

            {notificationActionError && !notificationsLoading && (
              <p className="patient-dashboard__notification-action-error" role="alert">
                {notificationActionError}
              </p>
            )}

            {!notificationsLoading && !notificationsError && notifications.length === 0 && (
              <div className="patient-dashboard__notification-state">
                <Bell size={22} aria-hidden="true" />
                <span>You're all caught up. New clinic updates will appear here.</span>
              </div>
            )}

            {!notificationsLoading && !notificationsError && notifications.length > 0 && (
              <ul className="patient-dashboard__notification-list">
                {notifications.map((notification) => (
                  <li
                    className={`patient-dashboard__notification-item${notification.readAt ? " is-read" : " is-unread"}`}
                    key={notification.id}
                  >
                    <span className="patient-dashboard__notification-icon">
                      {notification.type === "appointment_booked" || notification.type === "appointment_reminder"
                        ? <CalendarDays size={17} aria-hidden="true" />
                        : <Bell size={17} aria-hidden="true" />}
                    </span>
                    <div className="patient-dashboard__notification-copy">
                      <div className="patient-dashboard__notification-title-row">
                        <strong>{notification.title}</strong>
                        {notification.type === "appointment_reminder" && (
                          <span className="patient-dashboard__reminder-indicator">
                            Appointment reminder · {notification.appointment?.reminderIntervalMinutes === 60 ? "1 hour" : "24 hours"}
                          </span>
                        )}
                        {!notification.readAt && (
                          <span className="patient-dashboard__unread-indicator">Unread</span>
                        )}
                      </div>
                      <p>{notification.message}</p>
                      <time dateTime={notification.createdAt}>
                        {formatAppointmentDate(notification.createdAt)} at {formatAppointmentTime(notification.createdAt)}
                      </time>
                      {notification.appointment && (
                        <p className="patient-dashboard__reminder-time">
                          Appointment: {formatAppointmentDate(notification.appointment.scheduledAt)} at {formatAppointmentTime(notification.appointment.scheduledAt)}
                        </p>
                      )}
                    </div>
                    {notification.appointment?.href && (
                      <Link className="patient-dashboard__reminder-link" to={notification.appointment.href}>
                        View appointment
                      </Link>
                    )}
                    {!notification.readAt && (
                      <button
                        type="button"
                        className="patient-dashboard__mark-read-button"
                        onClick={() => markNotificationAsRead(notification.id)}
                        disabled={Boolean(markingNotificationId) || markingAllNotifications}
                        aria-label={`Mark ${notification.title} as read`}
                      >
                        {markingNotificationId === notification.id ? "Saving…" : "Mark as read"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <footer className="patient-dashboard__footer">
            <span>© 2026 ClinicFlow AI</span>
            <span>Healthcare made simpler.</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

export default PatientDashboard;
