import { useEffect, useState } from "react";
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Info,
  RefreshCw,
} from "lucide-react";

import { getStaffSchedule } from "../../services/staffService";
import {
  addLocalDays,
  formatStaffDate,
  formatStaffStatus,
  formatStaffTime,
  groupTasksByDay,
  localDayKey,
  startOfLocalWeek,
} from "../../utils/staff";

function StaffSchedulePage() {
  const [weekStart, setWeekStart] = useState(() => startOfLocalWeek());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;

    getStaffSchedule({
      from: weekStart,
      to: addLocalDays(weekStart, 7),
    })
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
  }, [weekStart, retryKey]);

  const goToWeek = (nextWeekStart) => {
    setLoading(true);
    setError(false);
    setWeekStart(nextWeekStart);
  };

  const retrySchedule = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const weekEnd = addLocalDays(weekStart, 6);
  const days = Array.from({ length: 7 }, (_, index) =>
    addLocalDays(weekStart, index)
  );
  const groups = groupTasksByDay(data?.tasks || []);
  const todayKey = localDayKey(new Date());
  const taskCount = data?.tasks?.length || 0;

  return (
    <div className="staff-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">Staff schedule</p>
          <h2 className="staff-page__title">My schedule</h2>
          <p className="staff-page__subtitle">
            Your weekly agenda, based on the work assigned to you. Times are
            shown in your local timezone.
          </p>
        </div>
        <div className="staff-week-nav">
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={() => goToWeek(addLocalDays(weekStart, -7))}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            Previous
          </button>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={() => goToWeek(startOfLocalWeek())}
          >
            This week
          </button>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={() => goToWeek(addLocalDays(weekStart, 7))}
          >
            Next
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </header>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">
              <CalendarRange size={16} aria-hidden="true" />{" "}
              {formatStaffDate(weekStart)} – {formatStaffDate(weekEnd)}
            </h3>
            <p className="staff-panel__subtitle">
              {taskCount} scheduled {taskCount === 1 ? "task" : "tasks"} this
              week.
            </p>
          </div>
          <button
            type="button"
            className="staff-button staff-button--ghost staff-button--small"
            onClick={retrySchedule}
            disabled={loading}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="staff-state" role="status">
            <span className="staff-spinner" aria-hidden="true" />
            <p>Loading your week…</p>
          </div>
        ) : error ? (
          <div className="staff-state staff-state--error" role="alert">
            <strong>We couldn’t load your schedule</strong>
            <p>Please check your connection and try again.</p>
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={retrySchedule}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : (
          <div className="staff-week-grid">
            {days.map((day) => {
              const key = localDayKey(day);
              const dayTasks = groups.get(key) || [];
              const isToday = key === todayKey;
              return (
                <div
                  key={key}
                  className={`staff-day${isToday ? " staff-day--today" : ""}`}
                >
                  <div className="staff-day__header">
                    <span className="staff-day__weekday">
                      {new Intl.DateTimeFormat(undefined, {
                        weekday: "short",
                      }).format(day)}
                    </span>
                    <span className="staff-day__date">
                      {new Intl.DateTimeFormat(undefined, {
                        day: "numeric",
                        month: "short",
                      }).format(day)}
                    </span>
                  </div>

                  {dayTasks.length === 0 ? (
                    <p className="staff-day__empty">No scheduled tasks</p>
                  ) : (
                    <div className="staff-day__tasks">
                      {dayTasks.map((task) => (
                        <span className="staff-day__task" key={task.id}>
                          <strong>{task.title}</strong>
                          <span>
                            <Clock3 size={9} aria-hidden="true" />{" "}
                            {formatStaffTime(task.dueAt) || "All day"} ·{" "}
                            {formatStaffStatus(task.status)}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">
              <Info size={15} aria-hidden="true" /> About your schedule
            </h3>
            <p className="staff-panel__subtitle">
              The shared staff foundation currently schedules task due dates.
            </p>
          </div>
        </div>
        <p className="staff-help">
          Shift rosters, working-hour templates, and leave or unavailability
          periods are not configured in the repository yet, so they are not
          shown here. This view is read-only; task dates are managed with your
          assigned work and cannot be changed from the schedule.
        </p>
        <p className="staff-help" style={{ marginTop: 8 }}>
          <CalendarDays size={11} aria-hidden="true" /> Week ranges are limited
          to seven days per request and displayed in your local timezone.
        </p>
      </section>
    </div>
  );
}

export default StaffSchedulePage;
