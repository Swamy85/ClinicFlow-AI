import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import { getCoordinatorDepartments } from "../../../services/coordinatorService";
import {
  CoordinatorEmpty,
  CoordinatorError,
  CoordinatorHeader,
  CoordinatorLoading,
  CoordinatorNotice,
} from "./CoordinatorComponents";
import {
  designationLabel,
  formatDateOnly,
  getApiError,
  todayDateInput,
} from "./coordinatorUtils";
import "../StaffPages.css";
import "./CoordinatorPages.css";

const validateRange = (from, to) => {
  if (!from && !to) return "";
  if (!from || !to) return "Provide both a start and end date.";
  if (from > to) return "The end date must be on or after the start date.";
  const span =
    (Date.parse(`${to}T00:00:00`) - Date.parse(`${from}T00:00:00`)) /
    (24 * 60 * 60 * 1_000);
  if (span > 30) return "The date range cannot exceed 31 days.";
  return "";
};

function CoordinatorDepartmentsPage() {
  const [rangeInput, setRangeInput] = useState({ from: "", to: "" });
  const [range, setRange] = useState({ from: "", to: "" });
  const [filterError, setFilterError] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getCoordinatorDepartments(range)
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load department coordination data.",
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
  }, [range, retryKey]);

  const applyRange = (event) => {
    event.preventDefault();
    const message = validateRange(rangeInput.from, rangeInput.to);
    setFilterError(message);
    if (message) return;
    setRange({ ...rangeInput });
  };

  const resetRange = () => {
    setRangeInput({ from: "", to: "" });
    setRange({ from: "", to: "" });
    setFilterError("");
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const departments = data?.departments || [];
  const today = todayDateInput();

  return (
    <div className="staff-page">
      <CoordinatorHeader
        eyebrow="Clinic coordination"
        title="Department coordination"
        subtitle="Compare staffing and coordination workload across the five clinic departments. Departments map directly to real staff designations."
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
      </CoordinatorHeader>

      <section className="staff-panel coord-filter-panel" aria-label="Department range filters">
        <form className="coord-filter-row" onSubmit={applyRange}>
          <label className="coord-compact-field">
            <span>From</span>
            <input
              className="staff-input"
              type="date"
              value={rangeInput.from}
              max={rangeInput.to || today}
              onChange={(event) =>
                setRangeInput((current) => ({
                  ...current,
                  from: event.target.value,
                }))
              }
            />
          </label>
          <label className="coord-compact-field">
            <span>To</span>
            <input
              className="staff-input"
              type="date"
              value={rangeInput.to}
              min={rangeInput.from || undefined}
              onChange={(event) =>
                setRangeInput((current) => ({
                  ...current,
                  to: event.target.value,
                }))
              }
            />
          </label>
          <button type="submit" className="staff-button staff-button--secondary">
            Apply range
          </button>
          <button
            type="button"
            className="staff-button staff-button--ghost"
            onClick={resetRange}
          >
            Today only
          </button>
        </form>
        {filterError && (
          <CoordinatorNotice tone="error">{filterError}</CoordinatorNotice>
        )}
        <p className="coord-help">
          Leave both dates empty to review the current day. Completed-task counts
          use the selected range; open and overdue counts reflect the current
          state.
        </p>
      </section>

      {loading ? (
        <CoordinatorLoading label="Loading department workload..." />
      ) : error ? (
        <CoordinatorError
          title="We could not load department data"
          description={error}
          onRetry={retry}
        />
      ) : departments.length === 0 ? (
        <section className="staff-panel">
          <CoordinatorEmpty
            title="No departments to show"
            description="Department summaries appear once staff accounts exist."
          />
        </section>
      ) : (
        <>
          <div className="coord-range-banner">
            <span>
              Reporting range:{" "}
              <strong>
                {data?.range?.from
                  ? `${formatDateOnly(data.range.from)} – ${formatDateOnly(
                      data.range.to,
                    )}`
                  : "Today"}
              </strong>
            </span>
            <span className="coord-muted">
              Timezone: {data?.range?.timezone || "clinic local time"}
            </span>
          </div>

          <section className="staff-panel staff-panel--flush">
            <div className="staff-panel__header coord-panel-header">
              <h3 className="staff-panel__title">
                Department workload
                <small>
                  {departments.reduce(
                    (sum, department) => sum + department.staffCount,
                    0,
                  )}{" "}
                  active staff across {departments.length} departments
                </small>
              </h3>
            </div>
            <div className="coord-table-wrap">
              <table className="coord-table">
                <thead>
                  <tr>
                    <th scope="col">Department</th>
                    <th scope="col">Designations</th>
                    <th scope="col" className="coord-number-col">
                      Active staff
                    </th>
                    <th scope="col" className="coord-number-col">
                      Total tasks
                    </th>
                    <th scope="col" className="coord-number-col">
                      Open
                    </th>
                    <th scope="col" className="coord-number-col">
                      Overdue
                    </th>
                    <th scope="col" className="coord-number-col">
                      Completed in range
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {departments.map((department) => (
                    <tr key={department.key}>
                      <td>
                        <strong>{department.label}</strong>
                        <small className="coord-task-subtitle">
                          {department.key}
                        </small>
                      </td>
                      <td>
                        <span className="coord-designation-list">
                          {department.designations.map((designation) => (
                            <span
                              className="staff-badge staff-badge--neutral"
                              key={designation}
                            >
                              {designationLabel(designation)}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="coord-number-col">{department.staffCount}</td>
                      <td className="coord-number-col">{department.totalTasks}</td>
                      <td className="coord-number-col">{department.openTasks}</td>
                      <td className="coord-number-col">
                        <span
                          className={
                            department.overdueTasks > 0
                              ? "coord-urgent-text"
                              : ""
                          }
                        >
                          {department.overdueTasks}
                        </span>
                      </td>
                      <td className="coord-number-col">
                        {department.completedInRange}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default CoordinatorDepartmentsPage;
