import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";

import {
  getCoordinatorTask,
  listCoordinatorStaff,
  reassignCoordinatorTask,
  updateCoordinatorTaskStatus,
} from "../../../services/coordinatorService";
import {
  CoordinatorError,
  CoordinatorHeader,
  CoordinatorLoading,
  CoordinatorNotice,
  DepartmentBadge,
  Field,
  PriorityBadge,
  TaskStatusBadge,
} from "./CoordinatorComponents";
import {
  formatDateTime,
  getApiError,
  getFieldErrors,
  personName,
  transitionLabel,
} from "./coordinatorUtils";
import "../StaffPages.css";
import "./CoordinatorPages.css";

const isOpen = (status) => ["pending", "in_progress"].includes(status);

const transitionButtonClass = (status) => {
  if (status === "completed") return "staff-button staff-button--primary";
  if (status === "cancelled") return "staff-button staff-button--danger";
  return "staff-button staff-button--secondary";
};

function CoordinatorTaskDetailPage() {
  const { taskId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const [success, setSuccess] = useState("");
  const [actionError, setActionError] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState("");
  const [reassigning, setReassigning] = useState(false);
  const [reassignForm, setReassignForm] = useState({
    assigneeId: "",
    reason: "",
  });
  const [reassignErrors, setReassignErrors] = useState({});

  const [staffDirectory, setStaffDirectory] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getCoordinatorTask(taskId)
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load this task."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [taskId, retryKey]);

  const task = data?.task;
  const history = data?.history || [];
  const open = task ? isOpen(task.status) : false;

  useEffect(() => {
    if (!open) return undefined;
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStaffLoading(true);
    setStaffError("");

    listCoordinatorStaff({ status: "active", page: 1, limit: 50 })
      .then((result) => {
        if (isCurrent) setStaffDirectory(result.staff || []);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setStaffError(
            getApiError(
              requestError,
              "We could not load staff eligible for reassignment.",
            ),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setStaffLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [open, taskId]);

  const reassignOptions = useMemo(
    () =>
      staffDirectory.filter(
        (member) =>
          member.assignable &&
          member.status === "active" &&
          member.id !== task?.assignee?.id,
      ),
    [staffDirectory, task?.assignee?.id],
  );

  const reload = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const changeStatus = async (status) => {
    setSuccess("");
    setActionError("");
    setUpdatingStatus(status);
    try {
      await updateCoordinatorTaskStatus(taskId, status);
      setSuccess(`Task status updated to ${status.replaceAll("_", " ")}.`);
      reload();
    } catch (requestError) {
      setActionError(
        getApiError(requestError, "We could not update this task status."),
      );
    } finally {
      setUpdatingStatus("");
    }
  };

  const submitReassign = async (event) => {
    event.preventDefault();
    setSuccess("");
    setActionError("");
    setReassignErrors({});

    if (!reassignForm.assigneeId) {
      setReassignErrors({ assigneeId: "Select a staff member." });
      return;
    }

    setReassigning(true);
    try {
      const result = await reassignCoordinatorTask(taskId, {
        assigneeId: reassignForm.assigneeId,
        reason: reassignForm.reason.trim(),
      });
      setSuccess(
        `Task reassigned to ${personName(result.task?.assignee, "the selected staff member")}.`,
      );
      setReassignForm({ assigneeId: "", reason: "" });
      reload();
    } catch (requestError) {
      setReassignErrors(getFieldErrors(requestError));
      setActionError(
        getApiError(requestError, "We could not reassign this task."),
      );
    } finally {
      setReassigning(false);
    }
  };

  return (
    <div className="staff-page">
      <CoordinatorHeader
        eyebrow="Clinic coordination"
        title="Task details"
        subtitle="Review coordination task ownership, progress and audit history."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/coordinator/tasks"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to tasks
        </Link>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={reload}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </CoordinatorHeader>

      {success && (
        <CoordinatorNotice tone="success">{success}</CoordinatorNotice>
      )}
      {actionError && (
        <CoordinatorNotice tone="error">{actionError}</CoordinatorNotice>
      )}

      {loading ? (
        <CoordinatorLoading label="Loading task details..." />
      ) : error ? (
        <CoordinatorError
          title="We could not load this task"
          description={error}
          onRetry={reload}
        />
      ) : !task ? (
        <CoordinatorError
          title="Task not found"
          description="This task may have been removed or you may not have access to it."
        />
      ) : (
        <>
          <section className="staff-panel" aria-labelledby="coord-task-heading">
            <div className="staff-panel__header">
              <h3 className="staff-panel__title" id="coord-task-heading">
                {task.title}
                <small>{task.categoryLabel}</small>
              </h3>
              <div className="coord-inline-badges">
                <TaskStatusBadge status={task.status} />
                <PriorityBadge priority={task.priority} />
                <DepartmentBadge department={task.department} />
              </div>
            </div>

            <p className="coord-task-description">
              {task.description || "No description was provided for this task."}
            </p>

            <dl className="coord-detail-grid">
              <div>
                <dt>Assignee</dt>
                <dd>
                  {personName(task.assignee, "Unassigned")}
                  {task.assignee?.designationLabel && (
                    <small>{task.assignee.designationLabel}</small>
                  )}
                </dd>
              </div>
              <div>
                <dt>Assigned by</dt>
                <dd>
                  {personName(task.assignedBy, "Coordinator")}
                  {task.assignedBy?.designationLabel && (
                    <small>{task.assignedBy.designationLabel}</small>
                  )}
                </dd>
              </div>
              <div>
                <dt>Department</dt>
                <dd>{task.departmentLabel}</dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>{task.priority}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatDateTime(task.createdAt)}</dd>
              </div>
              <div>
                <dt>Due</dt>
                <dd>{task.dueAt ? formatDateTime(task.dueAt) : "No due date"}</dd>
              </div>
              <div>
                <dt>Completed</dt>
                <dd>
                  {task.completedAt
                    ? formatDateTime(task.completedAt)
                    : "Not completed"}
                </dd>
              </div>
              <div>
                <dt>Reassignments</dt>
                <dd>
                  {task.reassignment?.count || 0}
                  {task.reassignment?.reassignedAt && (
                    <small>
                      Last {formatDateTime(task.reassignment.reassignedAt)}
                    </small>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <div className="staff-grid staff-grid--halves">
            <section
              className="staff-panel"
              aria-labelledby="coord-status-heading"
            >
              <div className="staff-panel__header">
                <h3 className="staff-panel__title" id="coord-status-heading">
                  Status and reassignment
                  <small>
                    Only transitions allowed by the shared task workflow are shown.
                  </small>
                </h3>
              </div>

              {task.allowedStatusTransitions?.length > 0 ? (
                <div className="coord-status-actions">
                  {task.allowedStatusTransitions.map((status) => (
                    <button
                      key={status}
                      type="button"
                      className={transitionButtonClass(status)}
                      onClick={() => changeStatus(status)}
                      disabled={Boolean(updatingStatus)}
                    >
                      {updatingStatus === status
                        ? "Updating..."
                        : transitionLabel(status)}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="coord-muted">
                  This task is {task.status.replaceAll("_", " ")} and has no
                  further status transitions.
                </p>
              )}

              {open ? (
                <form className="coord-form coord-reassign-form" onSubmit={submitReassign}>
                  <h4>Reassign this task</h4>
                  {staffError && (
                    <CoordinatorNotice tone="error">{staffError}</CoordinatorNotice>
                  )}
                  <Field
                    label="New assignee"
                    htmlFor="coord-reassign-assignee"
                    required
                    error={reassignErrors.assigneeId}
                    hint={
                      staffLoading
                        ? "Loading eligible staff..."
                        : "Active operational staff excluding the current assignee."
                    }
                  >
                    <select
                      id="coord-reassign-assignee"
                      className="staff-input"
                      value={reassignForm.assigneeId}
                      disabled={staffLoading || reassignOptions.length === 0}
                      onChange={(event) => {
                        setReassignForm((current) => ({
                          ...current,
                          assigneeId: event.target.value,
                        }));
                        setReassignErrors((current) => ({
                          ...current,
                          assigneeId: undefined,
                        }));
                      }}
                    >
                      <option value="">
                        {reassignOptions.length === 0
                          ? "No other assignable staff available"
                          : "Select a staff member"}
                      </option>
                      {reassignOptions.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.fullName} — {member.designationLabel}
                          {member.departmentLabel
                            ? ` (${member.departmentLabel})`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label="Reason"
                    htmlFor="coord-reassign-reason"
                    hint="Optional. Recorded in the task audit history."
                    error={reassignErrors.reason}
                  >
                    <input
                      id="coord-reassign-reason"
                      className="staff-input"
                      type="text"
                      maxLength={300}
                      value={reassignForm.reason}
                      onChange={(event) =>
                        setReassignForm((current) => ({
                          ...current,
                          reason: event.target.value,
                        }))
                      }
                      placeholder="e.g. Shift handover"
                    />
                  </Field>
                  <div className="coord-form-actions">
                    <button
                      type="submit"
                      className="staff-button staff-button--secondary"
                      disabled={reassigning || staffLoading}
                    >
                      {reassigning ? "Reassigning..." : "Reassign task"}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="coord-muted">
                  Completed and cancelled tasks can no longer be reassigned.
                </p>
              )}
            </section>

            <section
              className="staff-panel"
              aria-labelledby="coord-history-heading"
            >
              <div className="staff-panel__header">
                <h3 className="staff-panel__title" id="coord-history-heading">
                  Activity history
                  <small>Append-only task audit trail</small>
                </h3>
              </div>
              {history.length === 0 ? (
                <p className="coord-muted">No recorded activity for this task.</p>
              ) : (
                <ul className="coord-activity">
                  {history.map((item) => (
                    <li key={item.id} className="coord-activity__item">
                      <span
                        className="coord-activity__marker"
                        aria-hidden="true"
                      >
                        •
                      </span>
                      <div>
                        <p className="coord-activity__description">
                          {item.description}
                        </p>
                        <p className="coord-activity__meta">
                          {personName(item.actor, "Coordinator")} ·{" "}
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default CoordinatorTaskDetailPage;
