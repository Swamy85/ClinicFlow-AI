import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, RefreshCw, Search, X } from "lucide-react";

import {
  createCoordinatorTask,
  listCoordinatorStaff,
  listCoordinatorTasks,
} from "../../../services/coordinatorService";
import {
  CoordinatorEmpty,
  CoordinatorError,
  CoordinatorHeader,
  CoordinatorLoading,
  CoordinatorNotice,
  Field,
  Pagination,
  PriorityBadge,
  TaskStatusBadge,
} from "./CoordinatorComponents";
import {
  DEPARTMENT_OPTIONS,
  PRIORITY_OPTIONS,
  TASK_CATEGORY_LABELS,
  TASK_CATEGORY_OPTIONS,
  TASK_STATUS_OPTIONS,
  formatDateTime,
  getApiError,
  getFieldErrors,
  isOverdue,
  personName,
} from "./coordinatorUtils";
import "../StaffPages.css";
import "./CoordinatorPages.css";

const emptyForm = {
  title: "",
  description: "",
  category: "other",
  department: "",
  assigneeId: "",
  priority: "normal",
  dueAt: "",
};

function CoordinatorTasksPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    q: "",
    status: TASK_STATUS_OPTIONS.some(
      (option) => option.value === searchParams.get("status"),
    )
      ? searchParams.get("status")
      : "",
    department: "",
    overdue: searchParams.get("overdue") === "true",
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const [createOpen, setCreateOpen] = useState(
    searchParams.get("create") === "1",
  );
  const [form, setForm] = useState({
    ...emptyForm,
    department: searchParams.get("department") || "",
    assigneeId: searchParams.get("assigneeId") || "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");

  const [staffDirectory, setStaffDirectory] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listCoordinatorTasks({ ...filters, page, limit: 20 })
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load coordination tasks."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [filters, page, retryKey]);

  useEffect(() => {
    if (!createOpen) return undefined;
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
              "We could not load assignable staff members.",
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
  }, [createOpen]);

  const assignableStaff = useMemo(
    () =>
      staffDirectory.filter(
        (member) => member.assignable && member.status === "active",
      ),
    [staffDirectory],
  );

  const assigneeOptions = useMemo(
    () =>
      form.department
        ? assignableStaff.filter(
            (member) => member.department === form.department,
          )
        : assignableStaff,
    [assignableStaff, form.department],
  );

  const refresh = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const applySearch = (event) => {
    event.preventDefault();
    setPage(1);
    setFilters((current) => ({ ...current, q: searchInput.trim() }));
  };

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const resetFilters = () => {
    setSearchInput("");
    setPage(1);
    setFilters({ q: "", status: "", department: "", overdue: false });
  };

  const openCreate = () => {
    setSuccess("");
    setFormError("");
    setFieldErrors({});
    setCreateOpen(true);
    setSearchParams({}, { replace: true });
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setFormError("");
    setFieldErrors({});
    setForm(emptyForm);
    setSearchParams({}, { replace: true });
  };

  const updateForm = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  };

  const handleDepartmentChange = (department) => {
    setForm((current) => {
      const assignee = assignableStaff.find(
        (member) => member.id === current.assigneeId,
      );
      return {
        ...current,
        department,
        assigneeId:
          assignee && (!department || assignee.department === department)
            ? current.assigneeId
            : "",
      };
    });
    setFieldErrors((current) => ({
      ...current,
      department: undefined,
      assigneeId: undefined,
    }));
  };

  const handleAssigneeChange = (assigneeId) => {
    const member = assignableStaff.find((item) => item.id === assigneeId);
    setForm((current) => ({
      ...current,
      assigneeId,
      department: member?.department || current.department,
    }));
    setFieldErrors((current) => ({
      ...current,
      assigneeId: undefined,
      department: undefined,
    }));
  };

  const submitTask = async (event) => {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});

    const nextErrors = {};
    if (!form.assigneeId) nextErrors.assigneeId = "Select a staff member.";
    if (form.title.trim().length < 3) {
      nextErrors.title = "Task title must be at least 3 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await createCoordinatorTask({
        assigneeId: form.assigneeId,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        department: form.department,
        priority: form.priority,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : undefined,
      });
      setSuccess(
        `Task assigned to ${personName(result.task?.assignee, "the selected staff member")}.`,
      );
      setForm(emptyForm);
      setCreateOpen(false);
      setSearchParams({}, { replace: true });
      setPage(1);
      setRetryKey((value) => value + 1);
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      setFormError(
        getApiError(requestError, "We could not assign this task."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const tasks = data?.tasks || [];

  return (
    <div className="staff-page">
      <CoordinatorHeader
        eyebrow="Clinic coordination"
        title="Coordination task board"
        subtitle="Assign operational tasks to active staff in the five clinic departments and track progress to completion."
      >
        <button
          type="button"
          className="staff-button staff-button--primary"
          onClick={createOpen ? closeCreate : openCreate}
        >
          {createOpen ? (
            <>
              <X size={14} aria-hidden="true" />
              Close form
            </>
          ) : (
            <>
              <Plus size={14} aria-hidden="true" />
              Assign task
            </>
          )}
        </button>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </CoordinatorHeader>

      {success && (
        <CoordinatorNotice tone="success">{success}</CoordinatorNotice>
      )}

      {createOpen && (
        <section className="staff-panel" aria-labelledby="coord-create-heading">
          <div className="staff-panel__header">
            <h3 className="staff-panel__title" id="coord-create-heading">
              Assign a coordination task
              <small>
                Assignees are validated against active staff and their
                department on the server.
              </small>
            </h3>
          </div>

          {staffError && (
            <CoordinatorNotice tone="error">{staffError}</CoordinatorNotice>
          )}

          <form className="coord-form" onSubmit={submitTask} noValidate>
            <div className="coord-form-grid">
              <Field
                label="Task title"
                htmlFor="coord-task-title"
                required
                error={fieldErrors.title}
              >
                <input
                  id="coord-task-title"
                  className="staff-input"
                  type="text"
                  value={form.title}
                  maxLength={160}
                  onChange={(event) => updateForm("title", event.target.value)}
                  placeholder="e.g. Review morning check-in delays"
                />
              </Field>

              <Field
                label="Department"
                htmlFor="coord-task-department"
                hint="Optional. Filters the assignee list."
              >
                <select
                  id="coord-task-department"
                  className="staff-input"
                  value={form.department}
                  onChange={(event) =>
                    handleDepartmentChange(event.target.value)
                  }
                >
                  <option value="">Any operational department</option>
                  {DEPARTMENT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Assignee"
                htmlFor="coord-task-assignee"
                required
                error={fieldErrors.assigneeId}
                hint={
                  staffLoading
                    ? "Loading assignable staff..."
                    : form.department
                      ? "Active staff in the selected department."
                      : "Active staff across all operational departments."
                }
              >
                <select
                  id="coord-task-assignee"
                  className="staff-input"
                  value={form.assigneeId}
                  disabled={staffLoading || assigneeOptions.length === 0}
                  onChange={(event) =>
                    handleAssigneeChange(event.target.value)
                  }
                >
                  <option value="">
                    {assigneeOptions.length === 0
                      ? "No assignable staff available"
                      : "Select a staff member"}
                  </option>
                  {assigneeOptions.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName} — {member.designationLabel}
                      {member.departmentLabel ? ` (${member.departmentLabel})` : ""}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Category" htmlFor="coord-task-category">
                <select
                  id="coord-task-category"
                  className="staff-input"
                  value={form.category}
                  onChange={(event) =>
                    updateForm("category", event.target.value)
                  }
                >
                  {TASK_CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Priority" htmlFor="coord-task-priority">
                <select
                  id="coord-task-priority"
                  className="staff-input"
                  value={form.priority}
                  onChange={(event) =>
                    updateForm("priority", event.target.value)
                  }
                >
                  {PRIORITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Due date and time"
                htmlFor="coord-task-due"
                hint="Optional. Must be in the future."
                error={fieldErrors.dueAt}
              >
                <input
                  id="coord-task-due"
                  className="staff-input"
                  type="datetime-local"
                  value={form.dueAt}
                  onChange={(event) => updateForm("dueAt", event.target.value)}
                />
              </Field>
            </div>

            <Field
              label="Description"
              htmlFor="coord-task-description"
              hint="Up to 2000 characters."
              error={fieldErrors.description}
            >
              <textarea
                id="coord-task-description"
                className="staff-input coord-textarea"
                value={form.description}
                maxLength={2000}
                rows={3}
                onChange={(event) =>
                  updateForm("description", event.target.value)
                }
                placeholder="Describe the operational outcome expected from this task."
              />
            </Field>

            {formError && (
              <CoordinatorNotice tone="error">{formError}</CoordinatorNotice>
            )}

            <div className="coord-form-actions">
              <button
                type="submit"
                className="staff-button staff-button--primary"
                disabled={submitting || staffLoading}
              >
                {submitting ? "Assigning..." : "Assign task"}
              </button>
              <button
                type="button"
                className="staff-button staff-button--ghost"
                onClick={closeCreate}
                disabled={submitting}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="staff-panel coord-filter-panel" aria-label="Task filters">
        <form className="coord-searchbar" onSubmit={applySearch}>
          <span className="coord-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search tasks by title"
              aria-label="Search tasks by title"
              maxLength={100}
            />
          </span>
          <button type="submit" className="staff-button staff-button--secondary">
            Search
          </button>
        </form>
        <div className="coord-filter-row">
          <label className="coord-compact-field">
            <span>Status</span>
            <select
              value={filters.status}
              onChange={(event) => updateFilter("status", event.target.value)}
            >
              <option value="">All statuses</option>
              {TASK_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="coord-compact-field">
            <span>Department</span>
            <select
              value={filters.department}
              onChange={(event) =>
                updateFilter("department", event.target.value)
              }
            >
              <option value="">All departments</option>
              {DEPARTMENT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="coord-checkbox">
            <input
              type="checkbox"
              checked={filters.overdue}
              onChange={(event) =>
                updateFilter("overdue", event.target.checked)
              }
            />
            <span>Overdue only</span>
          </label>
          <button
            type="button"
            className="staff-button staff-button--ghost"
            onClick={resetFilters}
          >
            Reset filters
          </button>
        </div>
      </section>

      {loading ? (
        <CoordinatorLoading label="Loading coordination tasks..." />
      ) : error ? (
        <CoordinatorError
          title="We could not load coordination tasks"
          description={error}
          onRetry={refresh}
        />
      ) : (
        <section className="staff-panel staff-panel--flush">
          <div className="staff-panel__header coord-panel-header">
            <h3 className="staff-panel__title">
              Tasks
              <small>
                Showing {tasks.length} of {data?.pagination?.total ?? 0} tasks
              </small>
            </h3>
          </div>

          {tasks.length === 0 ? (
            <CoordinatorEmpty
              title="No coordination tasks match these filters"
              description="Adjust the filters or assign a new task to a department."
            />
          ) : (
            <>
              <div className="coord-table-wrap">
                <table className="coord-table">
                  <thead>
                    <tr>
                      <th scope="col">Task</th>
                      <th scope="col">Assignee</th>
                      <th scope="col">Department</th>
                      <th scope="col">Priority</th>
                      <th scope="col">Status</th>
                      <th scope="col">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((task) => (
                      <tr
                        key={task.id}
                        className={isOverdue(task) ? "is-overdue-row" : undefined}
                      >
                        <td>
                          <Link
                            className="coord-task-link"
                            to={`/staff/coordinator/tasks/${task.id}`}
                          >
                            {task.title}
                          </Link>
                          <small className="coord-task-subtitle">
                            {task.categoryLabel}
                          </small>
                        </td>
                        <td>
                          {personName(task.assignee, "Unassigned")}
                          {task.assignee?.designationLabel && (
                            <small className="coord-task-subtitle">
                              {task.assignee.designationLabel}
                            </small>
                          )}
                        </td>
                        <td>{task.departmentLabel}</td>
                        <td>
                          <PriorityBadge priority={task.priority} />
                        </td>
                        <td>
                          <TaskStatusBadge status={task.status} />
                        </td>
                        <td className="coord-nowrap">
                          {task.dueAt ? formatDateTime(task.dueAt) : "No due date"}
                          {isOverdue(task) && (
                            <small className="coord-overdue-label">Overdue</small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                pagination={data?.pagination}
                onPageChange={setPage}
                label="tasks"
              />
            </>
          )}
        </section>
      )}

      <p className="coord-footnote">
        Categories: {Object.values(TASK_CATEGORY_LABELS).join(", ")}. Completed
        and cancelled tasks are final and cannot be reassigned.
      </p>
    </div>
  );
}

export default CoordinatorTasksPage;
