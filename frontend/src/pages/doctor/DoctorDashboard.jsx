import { useEffect, useState } from "react";
import {
  CalendarDays,
  CalendarPlus,
  CircleCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Pill,
  Plane,
  RefreshCw,
  UsersRound,
} from "lucide-react";
import { Link } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import {
  getDailyAppointments,
  getDoctorAvailability,
  getDoctorRecentActivity,
  getDoctorStatistics,
  getUpcomingConsultations,
} from "../../services/doctorAppointmentService";
import "./DoctorDashboard.css";

const workspaceAreas = [
  {
    title: "Patients",
    description: "Review the patients connected to your appointments and their clinical context.",
    Icon: UsersRound,
    path: "/doctor/patients",
  },
  {
    title: "Prescriptions",
    description: "Open your prescription history, documents, and amendment trail.",
    Icon: Pill,
    path: "/doctor/prescriptions",
  },
];

function DoctorDashboard() {
  const { user } = useAuth();
  const [dailyAppointments, setDailyAppointments] = useState(null);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentsError, setAppointmentsError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [upcomingConsultations, setUpcomingConsultations] = useState(null);
  const [upcomingLoading, setUpcomingLoading] = useState(true);
  const [upcomingError, setUpcomingError] = useState(false);
  const [upcomingPage, setUpcomingPage] = useState(1);
  const [upcomingRefreshKey, setUpcomingRefreshKey] = useState(0);
  const [doctorStatistics, setDoctorStatistics] = useState(null);
  const [statisticsLoading, setStatisticsLoading] = useState(true);
  const [statisticsError, setStatisticsError] = useState(false);
  const [statisticsRefreshKey, setStatisticsRefreshKey] = useState(0);
  const [doctorAvailability, setDoctorAvailability] = useState(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState(false);
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);
  const [recentActivity, setRecentActivity] = useState(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState(false);
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);
  const doctorName = user?.fullName?.trim() || "Doctor";

  useEffect(() => {
    let isCurrentRequest = true;
    getDailyAppointments()
      .then((data) => {
        if (isCurrentRequest) {
          setDailyAppointments(data);
          setAppointmentsError(false);
        }
      })
      .catch(() => {
        if (isCurrentRequest) setAppointmentsError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setAppointmentsLoading(false);
      });

    return () => { isCurrentRequest = false; };
  }, [refreshKey]);

  useEffect(() => {
    let isCurrentRequest = true;
    getUpcomingConsultations({ page: upcomingPage, limit: 10 })
      .then((data) => {
        if (isCurrentRequest) {
          setUpcomingConsultations(data);
          setUpcomingError(false);
        }
      })
      .catch(() => {
        if (isCurrentRequest) setUpcomingError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setUpcomingLoading(false);
      });

    return () => { isCurrentRequest = false; };
  }, [upcomingPage, upcomingRefreshKey]);

  useEffect(() => {
    let isCurrentRequest = true;
    getDoctorStatistics()
      .then((data) => {
        if (isCurrentRequest) {
          setDoctorStatistics(data);
          setStatisticsError(false);
        }
      })
      .catch(() => {
        if (isCurrentRequest) setStatisticsError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setStatisticsLoading(false);
      });

    return () => { isCurrentRequest = false; };
  }, [statisticsRefreshKey]);

  useEffect(() => {
    let isCurrentRequest = true;
    getDoctorAvailability()
      .then((data) => {
        if (isCurrentRequest) {
          setDoctorAvailability(data?.availability ?? null);
          setScheduleError(false);
        }
      })
      .catch(() => {
        if (isCurrentRequest) setScheduleError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setScheduleLoading(false);
      });

    return () => { isCurrentRequest = false; };
  }, [scheduleRefreshKey]);

  useEffect(() => {
    let isCurrentRequest = true;
    getDoctorRecentActivity({ limit: 10 })
      .then((data) => {
        if (isCurrentRequest) {
          setRecentActivity(data);
          setActivityError(false);
        }
      })
      .catch(() => {
        if (isCurrentRequest) setActivityError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setActivityLoading(false);
      });

    return () => { isCurrentRequest = false; };
  }, [activityRefreshKey]);

  const refreshAppointments = () => {
    setAppointmentsLoading(true);
    setAppointmentsError(false);
    setRefreshKey((value) => value + 1);
  };
  const refreshUpcoming = () => {
    setUpcomingLoading(true);
    setUpcomingError(false);
    setUpcomingRefreshKey((value) => value + 1);
  };
  const refreshStatistics = () => {
    setStatisticsLoading(true);
    setStatisticsError(false);
    setStatisticsRefreshKey((value) => value + 1);
  };
  const refreshSchedule = () => {
    setScheduleLoading(true);
    setScheduleError(false);
    setScheduleRefreshKey((value) => value + 1);
  };
  const refreshActivity = () => {
    setActivityLoading(true);
    setActivityError(false);
    setActivityRefreshKey((value) => value + 1);
  };
  const statisticsCards = [
    { label: "Total Patients", key: "totalPatients", Icon: UsersRound, detail: "Distinct patients" },
    { label: "Total Appointments", key: "totalAppointments", Icon: CalendarDays, detail: "All time" },
    { label: "Completed Appointments", key: "completedAppointments", Icon: CircleCheck, detail: "All time" },
    { label: "Upcoming Appointments", key: "upcomingAppointments", Icon: Clock3, detail: "After today" },
    { label: "Cancelled Appointments", key: "cancelledAppointments", Icon: CalendarDays, detail: "All time" },
    { label: "Appointments Today", key: "todayAppointments", Icon: CalendarPlus, detail: "Doctor-local day" },
  ];
  const currentDate = dailyAppointments?.date
    ? new Intl.DateTimeFormat(undefined, {
      dateStyle: "full",
      timeZone: "UTC",
    }).format(new Date(`${dailyAppointments.date}T12:00:00.000Z`))
    : "Today's schedule";

  const formatAppointmentTime = (value) => new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: dailyAppointments?.timezone || "UTC",
  }).format(new Date(value));
  const formatConsultationDate = (value) => new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: upcomingConsultations?.timezone || "UTC",
  }).format(new Date(value));
  const formatConsultationTime = (value) => new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: upcomingConsultations?.timezone || "UTC",
  }).format(new Date(value));

  const scheduleTimezone = doctorAvailability?.timezone || "UTC";
  const localTodayParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: scheduleTimezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const localToday = Object.fromEntries(localTodayParts.map(({ type, value }) => [type, value]));
  const todayDate = `${localToday.year}-${localToday.month}-${localToday.day}`;
  const todayDayOfWeek = new Date(Date.UTC(Number(localToday.year), Number(localToday.month) - 1, Number(localToday.day))).getUTCDay();
  const todayLabel = new Intl.DateTimeFormat(undefined, {
    weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: scheduleTimezone,
  }).format(new Date());
  const weeklySchedule = doctorAvailability?.weeklySchedule || [];
  const dateOverrides = doctorAvailability?.dateOverrides || [];
  const todaysOverride = dateOverrides.find((item) => item.date === todayDate);
  const todaysWeeklyEntry = weeklySchedule.find((item) => item.dayOfWeek === todayDayOfWeek);
  const todaysEntry = todaysOverride || todaysWeeklyEntry;
  const scheduleIsConfigured = Boolean(doctorAvailability);
  const weekDays = [
    { value: 1, label: "Monday" }, { value: 2, label: "Tuesday" },
    { value: 3, label: "Wednesday" }, { value: 4, label: "Thursday" },
    { value: 5, label: "Friday" }, { value: 6, label: "Saturday" },
    { value: 0, label: "Sunday" },
  ];
  const formatPeriods = (periods = []) => periods.length
    ? periods.map((period) => `${period.startTime}–${period.endTime}`).join(", ")
    : "None configured";
  const getScheduleState = (entry) => {
    if (!entry) return "Not configured";
    return entry.isAvailable ? "Working day" : "Unavailable";
  };
  const upcomingOverrides = dateOverrides
    .filter((item) => item.date > todayDate)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  const leaves = doctorAvailability?.leaves || [];
  const todaysLeave = leaves.find(
    (leave) =>
      leave.status === "active" &&
      leave.startDate <= todayDate &&
      leave.endDate >= todayDate
  );
  const upcomingLeaves = leaves
    .filter((leave) => leave.status === "active" && leave.endDate >= todayDate)
    .slice()
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 4);
  const formatOverrideDate = (value) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, {
      weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: scheduleTimezone,
    }).format(new Date(Date.UTC(year, month - 1, day, 12)));
  };
  const formatActivityTimestamp = (value) => new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: recentActivity?.timezone || scheduleTimezone,
  }).format(new Date(value));

  return (
    <main className="doctor-dashboard" aria-labelledby="doctor-welcome-title">
      <section className="doctor-dashboard__welcome">
        <div>
          <span className="doctor-dashboard__eyebrow">DOCTOR WORKSPACE</span>
          <h2 id="doctor-welcome-title">Welcome back, {doctorName}</h2>
          <p>Here’s your practice overview for today.</p>
        </div>
        <a href="#daily-appointments" className="doctor-dashboard__welcome-link">View today’s appointments <CalendarDays size={16} aria-hidden="true" /></a>
      </section>

      <section className="doctor-dashboard__statistics" aria-labelledby="doctor-statistics-title">
        <div className="doctor-dashboard__daily-heading">
          <div>
            <span className="doctor-dashboard__eyebrow">PRACTICE OVERVIEW</span>
            <h2 id="doctor-statistics-title">Practice at a glance</h2>
            <p>Current totals from your appointment records.</p>
          </div>
          <button
            className="doctor-dashboard__refresh-button"
            type="button"
            onClick={refreshStatistics}
            disabled={statisticsLoading}
            aria-label="Refresh practice overview"
          >
            <RefreshCw size={16} aria-hidden="true" className={statisticsLoading ? "is-spinning" : ""} />
            <span>Refresh</span>
          </button>
        </div>
        {statisticsError ? (
          <div className="doctor-dashboard__appointment-state is-error" role="alert">
            <p>Patient statistics could not be loaded.</p>
            <button type="button" onClick={refreshStatistics}>Try again</button>
          </div>
        ) : (
          <div className={`doctor-dashboard__statistics-grid${statisticsLoading ? " is-loading" : ""}`} aria-busy={statisticsLoading}>
            {statisticsCards.map(({ label, key, Icon, detail }) => {
              const isTodayMetric = key === "todayAppointments";
              const metricLoading = isTodayMetric ? appointmentsLoading : statisticsLoading;
              const metricValue = isTodayMetric
                ? appointmentsError ? "—" : (dailyAppointments?.total ?? 0)
                : (doctorStatistics?.statistics?.[key] ?? 0);
              return (
                <article className="doctor-dashboard__stat-card" key={key} aria-label={`${label}: ${metricLoading ? "loading" : metricValue}`}>
                  <div className="doctor-dashboard__stat-icon"><Icon size={18} aria-hidden="true" /></div>
                  <div className="doctor-dashboard__stat-copy">
                    <span>{label}</span>
                    <strong>{metricLoading ? "..." : metricValue}</strong>
                    <small>{detail}</small>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {!statisticsLoading && !statisticsError && doctorStatistics?.statistics?.totalAppointments === 0 && (
          <p className="doctor-dashboard__statistics-empty">No appointment records are available for these statistics yet. All values are 0.</p>
        )}
      </section>

      <section id="schedule-overview" className="doctor-dashboard__schedule" aria-labelledby="schedule-overview-title">
        <div className="doctor-dashboard__daily-heading">
          <div>
            <span className="doctor-dashboard__eyebrow">YOUR AVAILABILITY</span>
            <h2 id="schedule-overview-title">Schedule Overview</h2>
            <p>Schedule times are shown in {scheduleTimezone}.</p>
          </div>
          <div className="doctor-dashboard__daily-actions">
            <Link className="doctor-dashboard__manage-link" to="/doctor/schedule">
              Manage schedule
            </Link>
            <button
              className="doctor-dashboard__refresh-button"
              type="button"
              onClick={refreshSchedule}
              disabled={scheduleLoading}
              aria-label="Refresh schedule overview"
            >
              <RefreshCw size={16} aria-hidden="true" className={scheduleLoading ? "is-spinning" : ""} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {scheduleLoading ? (
          <div className="doctor-dashboard__appointment-state" role="status" aria-live="polite">
            <span className="doctor-dashboard__spinner" aria-hidden="true" />
            <span>Loading schedule...</span>
          </div>
        ) : scheduleError ? (
          <div className="doctor-dashboard__appointment-state is-error" role="alert">
            <p>Schedule information could not be loaded.</p>
            <button type="button" onClick={refreshSchedule}>Try again</button>
          </div>
        ) : !scheduleIsConfigured ? (
          <div className="doctor-dashboard__appointment-state is-empty">
            <span className="doctor-dashboard__empty-icon"><Clock3 size={21} aria-hidden="true" /></span>
            <strong>No schedule configured.</strong>
            <p>Your availability has not been set up yet. No working days are assumed.</p>
          </div>
        ) : (
          <>
            {todaysLeave && (
              <div className="doctor-dashboard__leave-banner" role="status">
                <span className="doctor-dashboard__leave-banner-icon" aria-hidden="true">
                  <Plane size={18} />
                </span>
                <div>
                  <strong>You are on leave today.</strong>
                  <p>
                    {todaysLeave.startDate === todaysLeave.endDate
                      ? formatOverrideDate(todaysLeave.startDate)
                      : `${formatOverrideDate(todaysLeave.startDate)} to ${formatOverrideDate(todaysLeave.endDate)}`}
                    {todaysLeave.reason ? ` · ${todaysLeave.reason}` : ""}
                  </p>
                  <p>New appointment slots are blocked while this leave is active.</p>
                </div>
              </div>
            )}
            <div className="doctor-dashboard__schedule-today">
              <div className="doctor-dashboard__schedule-today-title">
                <div><span>Today’s Schedule</span><h3>{todayLabel}</h3></div>
                <span className={`doctor-dashboard__schedule-badge${todaysEntry?.isAvailable ? " is-working" : ""}`}>
                  {todaysOverride ? `Override · ${todaysOverride.isAvailable ? "Available" : "Unavailable"}` : getScheduleState(todaysEntry)}
                </span>
              </div>
              {todaysEntry?.isAvailable ? (
                <div className="doctor-dashboard__schedule-periods">
                  <div><strong>Working hours</strong><span>{formatPeriods(todaysEntry.workingHours)}</span></div>
                  <div><strong>Breaks</strong><span>{formatPeriods(todaysEntry.breaks)}</span></div>
                </div>
              ) : (
                <p className="doctor-dashboard__schedule-note">
                  {todaysEntry ? "No working hours apply today." : "There is no schedule entry for today; availability is not specified."}
                </p>
              )}
              {todaysOverride?.reason && <p className="doctor-dashboard__schedule-note">{todaysOverride.reason}</p>}
            </div>

            <div className="doctor-dashboard__schedule-block">
              <div className="doctor-dashboard__schedule-block-heading"><h3>Weekly Overview</h3><span>Monday to Sunday</span></div>
              <div className="doctor-dashboard__week-grid">
                {weekDays.map(({ value, label }) => {
                  const entry = weeklySchedule.find((item) => item.dayOfWeek === value);
                  return (
                    <article className="doctor-dashboard__week-day" key={value}>
                      <div><strong>{label}</strong><span className={`doctor-dashboard__schedule-status${entry?.isAvailable ? " is-working" : ""}`}>{getScheduleState(entry)}</span></div>
                      {entry?.isAvailable ? <><p>{formatPeriods(entry.workingHours)}</p><small>Break: {formatPeriods(entry.breaks)}</small></> : <p>{entry ? "No working hours" : "No schedule configured"}</p>}
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="doctor-dashboard__schedule-block">
              <div className="doctor-dashboard__schedule-block-heading"><h3>Date-specific overrides</h3><span>Overrides take precedence over weekly hours</span></div>
              {upcomingOverrides.length ? (
                <div className="doctor-dashboard__override-list">
                  {upcomingOverrides.slice(0, 8).map((override) => (
                    <article className="doctor-dashboard__override-item" key={override.date}>
                      <div><strong>{formatOverrideDate(override.date)}</strong><span>{override.isAvailable ? "Special working day" : "Unavailable"}</span></div>
                      {override.isAvailable && <p>{formatPeriods(override.workingHours)} <small>· Break: {formatPeriods(override.breaks)}</small></p>}
                      {override.reason && <small>{override.reason}</small>}
                    </article>
                  ))}
                </div>
              ) : <p className="doctor-dashboard__schedule-note">No upcoming date-specific overrides are configured.</p>}
            </div>

            <div className="doctor-dashboard__schedule-block">
              <div className="doctor-dashboard__schedule-block-heading"><h3>Upcoming leave</h3><span>Self-managed · blocks new slots</span></div>
              {upcomingLeaves.length ? (
                <div className="doctor-dashboard__override-list">
                  {upcomingLeaves.map((leave) => (
                    <article className="doctor-dashboard__override-item" key={leave.id}>
                      <div>
                        <strong>{formatOverrideDate(leave.startDate)}</strong>
                        <span>{leave.startDate <= todayDate ? "On leave now" : "Upcoming"}</span>
                      </div>
                      <p>
                        {leave.endDate === leave.startDate
                          ? "Full-day leave"
                          : `Through ${formatOverrideDate(leave.endDate)}`}
                        {leave.reason ? ` · ${leave.reason}` : ""}
                      </p>
                    </article>
                  ))}
                </div>
              ) : <p className="doctor-dashboard__schedule-note">No active leave is scheduled. Manage leave from My Schedule.</p>}
            </div>
          </>
        )}
      </section>

      <section id="daily-appointments" className="doctor-dashboard__daily" aria-labelledby="daily-appointments-title">
        <div className="doctor-dashboard__daily-heading">
          <div>
            <span className="doctor-dashboard__eyebrow">YOUR CLINIC DAY</span>
            <h2 id="daily-appointments-title">Daily Appointments</h2>
            <p>{currentDate}</p>
          </div>
          <div className="doctor-dashboard__daily-actions">
            <Link className="doctor-dashboard__manage-link" to="/doctor/appointments">
              Manage all appointments
            </Link>
            {!appointmentsLoading && !appointmentsError && dailyAppointments && (
              <span className="doctor-dashboard__appointment-total">
                {dailyAppointments.total} {dailyAppointments.total === 1 ? "appointment" : "appointments"}
              </span>
            )}
            <button
              className="doctor-dashboard__refresh-button"
              type="button"
              onClick={refreshAppointments}
              disabled={appointmentsLoading}
              aria-label="Refresh daily appointments"
            >
              <RefreshCw size={16} aria-hidden="true" className={appointmentsLoading ? "is-spinning" : ""} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {appointmentsLoading ? (
          <div className="doctor-dashboard__appointment-state" role="status" aria-live="polite">
            <span className="doctor-dashboard__spinner" aria-hidden="true" />
            <span>Loading today's appointments...</span>
          </div>
        ) : appointmentsError ? (
          <div className="doctor-dashboard__appointment-state is-error" role="alert">
            <p>Daily appointments could not be loaded.</p>
            <button type="button" onClick={refreshAppointments}>Try again</button>
          </div>
        ) : dailyAppointments?.appointments?.length ? (
          <div className="doctor-dashboard__appointment-list">
            {dailyAppointments.appointments
              .slice()
              .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
              .map((appointment) => (
                <article className="doctor-dashboard__appointment-card" key={appointment.id}>
                  <div className="doctor-dashboard__appointment-time">
                    <strong>{formatAppointmentTime(appointment.scheduledAt)}</strong>
                    <span>{appointment.durationMinutes} min</span>
                  </div>
                  <div className="doctor-dashboard__appointment-patient">
                    <span className="doctor-dashboard__patient-avatar" aria-hidden="true">
                      {(appointment.patientName || "P").trim().charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <h3>{appointment.patientName}</h3>
                      {appointment.reason && <p>{appointment.reason}</p>}
                    </div>
                  </div>
                  <div className="doctor-dashboard__appointment-meta">
                    <span className="doctor-dashboard__appointment-type">
                      {appointment.type === "video" ? "Video visit" : "In person"}
                    </span>
                    <span className={`doctor-dashboard__appointment-status status-${appointment.status.replaceAll("_", "-")}`}>
                      {appointment.status.replaceAll("_", " ")}
                    </span>
                  </div>
                </article>
              ))}
          </div>
        ) : (
          <div className="doctor-dashboard__appointment-state is-empty">
            <span className="doctor-dashboard__empty-icon"><CalendarDays size={21} aria-hidden="true" /></span>
            <strong>No appointments scheduled for today.</strong>
            <p>Your daily appointment list will appear here when bookings are available.</p>
          </div>
        )}
      </section>

      <section className="doctor-dashboard__upcoming" aria-labelledby="upcoming-consultations-title">
        <div className="doctor-dashboard__daily-heading">
          <div>
            <span className="doctor-dashboard__eyebrow">AFTER TODAY</span>
            <h2 id="upcoming-consultations-title">Upcoming Consultations</h2>
            <p>
              {upcomingConsultations?.fromDate
                ? `Starting ${new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${upcomingConsultations.fromDate}T12:00:00.000Z`))}`
                : "Future appointments after today's schedule"}
            </p>
          </div>
          <button
            className="doctor-dashboard__refresh-button"
            type="button"
            onClick={refreshUpcoming}
            disabled={upcomingLoading}
            aria-label="Refresh upcoming consultations"
          >
            <RefreshCw size={16} aria-hidden="true" className={upcomingLoading ? "is-spinning" : ""} />
            <span>Refresh</span>
          </button>
        </div>

        {upcomingLoading ? (
          <div className="doctor-dashboard__appointment-state" role="status" aria-live="polite">
            <span className="doctor-dashboard__spinner" aria-hidden="true" />
            <span>Loading upcoming consultations...</span>
          </div>
        ) : upcomingError ? (
          <div className="doctor-dashboard__appointment-state is-error" role="alert">
            <p>Upcoming consultations could not be loaded.</p>
            <button type="button" onClick={refreshUpcoming}>Try again</button>
          </div>
        ) : upcomingConsultations?.appointments?.length ? (
          <>
            <div className="doctor-dashboard__upcoming-list">
              {upcomingConsultations.appointments.map((appointment) => (
                <article className="doctor-dashboard__upcoming-card" key={appointment.id}>
                  <div className="doctor-dashboard__upcoming-date">
                    <CalendarDays size={17} aria-hidden="true" />
                    <span>{formatConsultationDate(appointment.scheduledAt)}</span>
                  </div>
                  <div className="doctor-dashboard__upcoming-patient">
                    <span className="doctor-dashboard__patient-avatar" aria-hidden="true">
                      {(appointment.patientName || "P").trim().charAt(0).toUpperCase()}
                    </span>
                    <strong>{appointment.patientName}</strong>
                  </div>
                  <div className="doctor-dashboard__upcoming-time">
                    <Clock3 size={15} aria-hidden="true" />
                    <span>{formatConsultationTime(appointment.scheduledAt)}</span>
                    <span className="doctor-dashboard__upcoming-duration">{appointment.durationMinutes} min</span>
                  </div>
                  <div className="doctor-dashboard__appointment-meta">
                    <span className="doctor-dashboard__appointment-type">
                      {appointment.type === "video" ? "Video visit" : "In person"}
                    </span>
                    <span className={`doctor-dashboard__appointment-status status-${appointment.status.replaceAll("_", "-")}`}>
                      {appointment.status.replaceAll("_", " ")}
                    </span>
                  </div>
                </article>
              ))}
            </div>
            {upcomingConsultations.pagination.totalPages > 1 && (
              <div className="doctor-dashboard__pagination" aria-label="Upcoming consultation pages">
                <span>
                  Page {upcomingConsultations.pagination.page} of {upcomingConsultations.pagination.totalPages}
                </span>
                <div>
                  <button
                    type="button"
                    aria-label="Previous page"
                    onClick={() => { setUpcomingLoading(true); setUpcomingPage((page) => page - 1); }}
                    disabled={upcomingLoading || upcomingPage <= 1}
                  ><ChevronLeft size={17} aria-hidden="true" /></button>
                  <button
                    type="button"
                    aria-label="Next page"
                    onClick={() => { setUpcomingLoading(true); setUpcomingPage((page) => page + 1); }}
                    disabled={upcomingLoading || upcomingPage >= upcomingConsultations.pagination.totalPages}
                  ><ChevronRight size={17} aria-hidden="true" /></button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="doctor-dashboard__appointment-state is-empty">
            <span className="doctor-dashboard__empty-icon"><CalendarDays size={21} aria-hidden="true" /></span>
            <strong>No upcoming consultations.</strong>
            <p>Future pending or confirmed appointments will appear here.</p>
          </div>
        )}
      </section>

      <section className="doctor-dashboard__activity" aria-labelledby="doctor-recent-activity-title">
        <div className="doctor-dashboard__daily-heading">
          <div>
            <span className="doctor-dashboard__eyebrow">RECENT EVENTS</span>
            <h2 id="doctor-recent-activity-title">Recent Activity</h2>
            <p>Showing up to {recentActivity?.limit || 10} most recent recorded events.</p>
          </div>
          <button
            className="doctor-dashboard__refresh-button"
            type="button"
            onClick={refreshActivity}
            disabled={activityLoading}
            aria-label="Refresh recent activity"
          >
            <RefreshCw size={16} aria-hidden="true" className={activityLoading ? "is-spinning" : ""} />
            <span>Refresh</span>
          </button>
        </div>

        {activityLoading ? (
          <div className="doctor-dashboard__appointment-state" role="status" aria-live="polite">
            <span className="doctor-dashboard__spinner" aria-hidden="true" />
            <span>Loading recent activity...</span>
          </div>
        ) : activityError ? (
          <div className="doctor-dashboard__appointment-state is-error" role="alert">
            <p>Recent activity could not be loaded.</p>
            <button type="button" onClick={refreshActivity}>Try again</button>
          </div>
        ) : recentActivity?.activities?.length ? (
          <div className="doctor-dashboard__activity-list">
            {recentActivity.activities.map((activity) => (
              <article className="doctor-dashboard__activity-item" key={activity.id}>
                <span className="doctor-dashboard__activity-icon" aria-hidden="true"><CalendarPlus size={17} /></span>
                <div className="doctor-dashboard__activity-copy">
                  <strong>{activity.title}</strong>
                  <p>{activity.patientName || "Patient information unavailable"}</p>
                  {activity.appointment?.id && <small>Appointment #{activity.appointment.id.slice(-8).toUpperCase()}</small>}
                </div>
                <time dateTime={activity.occurredAt}>{formatActivityTimestamp(activity.occurredAt)}</time>
              </article>
            ))}
          </div>
        ) : (
          <div className="doctor-dashboard__appointment-state is-empty">
            <span className="doctor-dashboard__empty-icon"><CalendarDays size={21} aria-hidden="true" /></span>
            <strong>No recent activity recorded.</strong>
            <p>Appointment bookings with recorded creation times will appear here.</p>
          </div>
        )}
      </section>

      <section className="doctor-dashboard__features" aria-labelledby="doctor-features-title">
        <div className="doctor-dashboard__section-heading">
          <div>
            <span className="doctor-dashboard__eyebrow">CLINICAL WORKSPACE</span>
            <h2 id="doctor-features-title">Your workspace</h2>
          </div>
          <span className="doctor-dashboard__status">Available</span>
        </div>
        <p className="doctor-dashboard__section-intro">Open your patient directory or prescription history to review doctor-scoped records.</p>

        <div className="doctor-dashboard__feature-grid">
          {workspaceAreas.map(({ title, description, Icon, path }) => (
            <Link className="doctor-dashboard__feature-card" to={path} key={title}>
              <span className="doctor-dashboard__feature-icon"><Icon size={19} aria-hidden="true" /></span>
              <div>
                <div className="doctor-dashboard__feature-title"><h3>{title}</h3><span>Open</span></div>
                <p>{description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

export default DoctorDashboard;
