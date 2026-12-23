import { useEffect, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Play,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";

import {
  getStaffTasks,
  updateStaffTaskStatus,
} from "../../services/staffService";
import {
  formatStaffDateTime,
  formatStaffPriority,
  formatStaffStatus,
} from "../../utils/staff";

const STATUS_FILTERS = [
  { value: "", label: "All tasks" },
  { value: "pending", label: "Pending" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const statusBadgeClass = (status) =>
  `staff-badge staff-badge--${status.replaceAll("_", "-")}`;

const transitionLabel = (currentStatus, nextStatus) => {
  if (nextStatus === "in_progress") return "Start task";
  if (nextStatus === "completed") return "Mark complete";
  if (nextStatus === "cancelled") return "Cancel task";
  if (nextStatus === "pending") return "Move to pending";
  return nextStatus;
};

const transitionIcon = (nextStatus) => {
  if (nextStatus === "in_progress") return Play;
  if (nextStatus === "completed") return CheckCircle2;
  if (nextStatus === "cancelled") return XCircle;
  return RotateCcw;
};

function StaffTasksPage() {
  const [filter, setFilter] = useState("");
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [pendingTaskId, setPendingTaskId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let isCurrent = true;

    getStaffTasks({ status: filter || undefined, limit: 50 })
      .then((result) => {
        if (!isCurrent) return;
        setTasks(result.tasks);
        setTotal(result.total);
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
  }, [filter, retryKey]);

  const selectFilter = (nextFilter) => {
    if (nextFilter === filter) return;
    setLoading(true);
    setError(false);
    setFilter(nextFilter);
  };

  const retryTasks = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const handleStatusChange = async (task, nextStatus) => {
    if (pendingTaskId) return;
    setPendingTaskId(task.id);
    setActionError("");
    setSuccessMessage("");

    try {
      const updated = await updateStaffTaskStatus(task.id, nextStatus);
      setTasks((current) => {
        const next = current.map((item) =>
          item.id === updated.id ? updated : item
        );
        return filter
          ? next.filter((item) => item.status === filter)
          : next;
      });
      if (filter && updated.status !== filter) {
        setTotal((value) => Math.max(0, value - 1));
      }
      setSuccessMessage(
        `“${updated.title}” is now ${formatStaffStatus(updated.status).toLowerCase()}.`
      );
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          "We couldn’t update this task. Please try again."
      );
    } finally {
      setPendingTaskId(null);
    }
  };

  return (
    <div className="staff-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">Assigned tasks</p>
          <h2 className="staff-page__title">My tasks</h2>
          <p className="staff-page__subtitle">
            Review the work assigned to you and update progress using the
            available status transitions.
          </p>
        </div>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retryTasks}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </header>

      <div className="staff-tabs" role="tablist" aria-label="Filter tasks by status">
        {STATUS_FILTERS.map((item) => (
          <button
            key={item.label}
            type="button"
            role="tab"
            aria-selected={filter === item.value}
            className={`staff-tab${filter === item.value ? " is-active" : ""}`}
            onClick={() => selectFilter(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {successMessage && (
        <p className="staff-alert staff-alert--success" role="status">
          {successMessage}
        </p>
      )}
      {actionError && (
        <p className="staff-alert staff-alert--error" role="alert">
          {actionError}
        </p>
      )}

      {loading ? (
        <section className="staff-panel staff-state" role="status">
          <span className="staff-spinner" aria-hidden="true" />
          <p>Loading your assigned tasks…</p>
        </section>
      ) : error ? (
        <section className="staff-panel staff-state staff-state--error" role="alert">
          <strong>We couldn’t load your tasks</strong>
          <p>Please check your connection and try again.</p>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={retryTasks}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        </section>
      ) : tasks.length === 0 ? (
        <section className="staff-panel">
          <div className="staff-empty">
            <span className="staff-empty__icon">
              <ClipboardList size={18} aria-hidden="true" />
            </span>
            <strong>
              {filter ? "No tasks in this status" : "No tasks assigned yet"}
            </strong>
            <p>
              {filter
                ? "Try a different status filter to review your other tasks."
                : "When work is assigned to you, it will appear here with its priority and due date."}
            </p>
          </div>
        </section>
      ) : (
        <>
          <p className="staff-help">
            Showing {tasks.length} of {total} assigned{" "}
            {total === 1 ? "task" : "tasks"}.
          </p>
          <div className="staff-stack">
            {tasks.map((task) => (
              <article className="staff-task" key={task.id}>
                <div className="staff-task__top">
                  <div>
                    <h3 className="staff-task__title">{task.title}</h3>
                    {task.description && (
                      <p className="staff-task__description">
                        {task.description}
                      </p>
                    )}
                  </div>
                  <span className={statusBadgeClass(task.status)}>
                    {formatStaffStatus(task.status)}
                  </span>
                </div>

                <div className="staff-task__meta">
                  <span className={`staff-badge staff-badge--${task.priority}`}>
                    {formatStaffPriority(task.priority)} priority
                  </span>
                  <span>
                    <CalendarClock size={12} aria-hidden="true" />
                    {task.dueAt
                      ? `Due ${formatStaffDateTime(task.dueAt)}`
                      : "No due date"}
                  </span>
                  {task.completedAt && (
                    <span>
                      <Clock3 size={12} aria-hidden="true" />
                      Completed {formatStaffDateTime(task.completedAt)}
                    </span>
                  )}
                </div>

                {task.allowedStatusTransitions?.length > 0 ? (
                  <div className="staff-task__actions">
                    <span className="staff-task__actions-label">
                      Update status
                    </span>
                    {task.allowedStatusTransitions.map((nextStatus) => {
                      const Icon = transitionIcon(nextStatus);
                      return (
                        <button
                          key={nextStatus}
                          type="button"
                          className={`staff-button staff-button--small ${
                            nextStatus === "cancelled"
                              ? "staff-button--danger"
                              : "staff-button--secondary"
                          }`}
                          onClick={() => handleStatusChange(task, nextStatus)}
                          disabled={pendingTaskId === task.id}
                        >
                          <Icon size={13} aria-hidden="true" />
                          {pendingTaskId === task.id
                            ? "Updating…"
                            : transitionLabel(task.status, nextStatus)}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="staff-help" style={{ marginTop: 12 }}>
                    This task is closed. No further status changes are available.
                  </p>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default StaffTasksPage;
