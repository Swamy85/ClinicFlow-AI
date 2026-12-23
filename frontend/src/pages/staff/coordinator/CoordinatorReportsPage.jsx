import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";

import { getCoordinatorReport } from "../../../services/coordinatorService";
import {
  CoordinatorError,
  CoordinatorHeader,
  CoordinatorLoading,
  CoordinatorNotice,
} from "./CoordinatorComponents";
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_TYPE_LABELS,
  DEPARTMENT_OPTIONS,
  REPORT_TYPE_LABELS,
  REPORT_TYPE_OPTIONS,
  TASK_STATUS_LABELS,
  defaultReportRange,
  formatDateTime,
  formatRange,
  getApiError,
  labelFor,
} from "./coordinatorUtils";
import "../StaffPages.css";
import "./CoordinatorPages.css";

const SUMMARY_FIELDS = {
  appointment_flow: [
    ["total", "Appointments"],
    ["pending", "Pending"],
    ["confirmed", "Confirmed"],
    ["checkedIn", "Checked in"],
    ["completed", "Completed"],
    ["cancelled", "Cancelled"],
    ["noShow", "No show"],
  ],
  task_completion: [
    ["tasksCreated", "Tasks created"],
    ["completedInRange", "Completed in range"],
    ["overdueNow", "Overdue now"],
    ["openCreatedTasks", "Open from created"],
  ],
  department_workload: [
    ["departments", "Departments"],
    ["activeStaff", "Active staff"],
    ["openTasks", "Open tasks"],
    ["overdueTasks", "Overdue tasks"],
    ["completedInRange", "Completed in range"],
  ],
};

const REPORT_DESCRIPTIONS = {
  appointment_flow:
    "Aggregate appointment counts by status and visit type for the selected range. No patient or clinical data is included.",
  task_completion:
    "Aggregate coordination task creation, completion and overdue counts. Department filtering is optional.",
  department_workload:
    "Current staffing and coordination workload across the five operational departments, with completed-task counts for the selected range.",
};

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

function SummaryCards({ fields, summary }) {
  return (
    <section className="staff-grid staff-grid--stats" aria-label="Report summary">
      {fields.map(([key, label]) => (
        <div className="staff-stat" key={key}>
          <span className="staff-stat__label">{label}</span>
          <strong className="staff-stat__value">{summary?.[key] ?? 0}</strong>
        </div>
      ))}
    </section>
  );
}

function AppointmentFlowReport({ breakdown }) {
  const byStatus = breakdown?.byStatus || [];
  const byType = breakdown?.byType || [];

  return (
    <div className="staff-grid staff-grid--halves">
      <section className="staff-panel">
        <div className="staff-panel__header">
          <h3 className="staff-panel__title">By appointment status</h3>
        </div>
        <div className="coord-table-wrap">
          <table className="coord-table">
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col" className="coord-number-col">
                  Count
                </th>
              </tr>
            </thead>
            <tbody>
              {byStatus.map((row) => (
                <tr key={row.status}>
                  <td>{labelFor(APPOINTMENT_STATUS_LABELS, row.status)}</td>
                  <td className="coord-number-col">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="staff-panel">
        <div className="staff-panel__header">
          <h3 className="staff-panel__title">By appointment type</h3>
        </div>
        <div className="coord-table-wrap">
          <table className="coord-table">
            <thead>
              <tr>
                <th scope="col">Type</th>
                <th scope="col" className="coord-number-col">
                  Count
                </th>
              </tr>
            </thead>
            <tbody>
              {byType.length === 0 ? (
                <tr>
                  <td colSpan={2} className="coord-muted">
                    No appointments in this range.
                  </td>
                </tr>
              ) : (
                byType.map((row) => (
                  <tr key={row.type}>
                    <td>{labelFor(APPOINTMENT_TYPE_LABELS, row.type)}</td>
                    <td className="coord-number-col">{row.count}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function TaskCompletionReport({ breakdown }) {
  const byStatus = breakdown?.byStatus || [];
  const byDepartment = breakdown?.byDepartment || [];

  return (
    <div className="staff-grid staff-grid--halves">
      <section className="staff-panel">
        <div className="staff-panel__header">
          <h3 className="staff-panel__title">
            Created tasks by status
            <small>Status at report generation time</small>
          </h3>
        </div>
        <div className="coord-table-wrap">
          <table className="coord-table">
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col" className="coord-number-col">
                  Count
                </th>
              </tr>
            </thead>
            <tbody>
              {byStatus.map((row) => (
                <tr key={row.status}>
                  <td>{labelFor(TASK_STATUS_LABELS, row.status)}</td>
                  <td className="coord-number-col">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="staff-panel">
        <div className="staff-panel__header">
          <h3 className="staff-panel__title">Created tasks by department</h3>
        </div>
        <div className="coord-table-wrap">
          <table className="coord-table">
            <thead>
              <tr>
                <th scope="col">Department</th>
                <th scope="col" className="coord-number-col">
                  Count
                </th>
              </tr>
            </thead>
            <tbody>
              {byDepartment.map((row) => (
                <tr key={row.department}>
                  <td>{row.label}</td>
                  <td className="coord-number-col">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function DepartmentWorkloadReport({ breakdown }) {
  const departments = breakdown?.departments || [];

  return (
    <section className="staff-panel staff-panel--flush">
      <div className="staff-panel__header coord-panel-header">
        <h3 className="staff-panel__title">
          Department workload
          <small>Staffing counts and task workload by department</small>
        </h3>
      </div>
      <div className="coord-table-wrap">
        <table className="coord-table">
          <thead>
            <tr>
              <th scope="col">Department</th>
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
            {departments.map((row) => (
              <tr key={row.key}>
                <td>{row.label}</td>
                <td className="coord-number-col">{row.staffCount}</td>
                <td className="coord-number-col">{row.totalTasks}</td>
                <td className="coord-number-col">{row.openTasks}</td>
                <td className="coord-number-col">
                  <span
                    className={row.overdueTasks > 0 ? "coord-urgent-text" : ""}
                  >
                    {row.overdueTasks}
                  </span>
                </td>
                <td className="coord-number-col">{row.completedInRange}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CoordinatorReportsPage() {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => {
    const requestedType = searchParams.get("type");
    const initial = defaultReportRange(7);
    return {
      type: REPORT_TYPE_OPTIONS.some((option) => option.value === requestedType)
        ? requestedType
        : "appointment_flow",
      from: initial.from,
      to: initial.to,
      department: "",
    };
  });
  const [query, setQuery] = useState(() => {
    const requestedType = searchParams.get("type");
    const initial = defaultReportRange(7);
    return {
      type: REPORT_TYPE_OPTIONS.some((option) => option.value === requestedType)
        ? requestedType
        : "appointment_flow",
      from: initial.from,
      to: initial.to,
      department: "",
    };
  });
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

    getCoordinatorReport(query)
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not generate this operational report.",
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
  }, [query, retryKey]);

  const updateFilter = (key, value) => {
    setFilters((current) => {
      if (key === "type" && value === "appointment_flow") {
        return { ...current, type: value, department: "" };
      }
      return { ...current, [key]: value };
    });
    setFilterError("");
  };

  const runReport = (event) => {
    event.preventDefault();
    const message = validateRange(filters.from, filters.to);
    if (message) {
      setFilterError(message);
      return;
    }
    setQuery({ ...filters });
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const summaryFields = useMemo(
    () => SUMMARY_FIELDS[data?.type] || [],
    [data?.type],
  );
  const departmentDisabled = filters.type === "appointment_flow";

  return (
    <div className="staff-page">
      <CoordinatorHeader
        eyebrow="Clinic coordination"
        title="Operational reports"
        subtitle="Generate aggregate reports for appointment flow, task completion and department workload. Reports exclude patient identifiers, clinical detail and financial data."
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

      <section className="staff-panel coord-filter-panel" aria-label="Report filters">
        <form className="coord-form" onSubmit={runReport}>
          <div className="coord-form-grid">
            <label className="coord-compact-field">
              <span>Report type</span>
              <select
                className="staff-input"
                value={filters.type}
                onChange={(event) => updateFilter("type", event.target.value)}
              >
                {REPORT_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="coord-compact-field">
              <span>From</span>
              <input
                className="staff-input"
                type="date"
                value={filters.from}
                onChange={(event) => updateFilter("from", event.target.value)}
              />
            </label>
            <label className="coord-compact-field">
              <span>To</span>
              <input
                className="staff-input"
                type="date"
                value={filters.to}
                onChange={(event) => updateFilter("to", event.target.value)}
              />
            </label>
            <label className="coord-compact-field">
              <span>Department</span>
              <select
                className="staff-input"
                value={filters.department}
                disabled={departmentDisabled}
                onChange={(event) =>
                  updateFilter("department", event.target.value)
                }
              >
                <option value="">
                  {departmentDisabled
                    ? "Not applicable"
                    : "All departments"}
                </option>
                {DEPARTMENT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="coord-form-actions">
            <button
              type="submit"
              className="staff-button staff-button--primary"
              disabled={loading}
            >
              {loading ? "Generating..." : "Generate report"}
            </button>
          </div>
        </form>
        {filterError && (
          <CoordinatorNotice tone="error">{filterError}</CoordinatorNotice>
        )}
        <p className="coord-help">{REPORT_DESCRIPTIONS[filters.type]}</p>
      </section>

      {loading ? (
        <CoordinatorLoading label="Generating report..." />
      ) : error ? (
        <CoordinatorError
          title="We could not generate this report"
          description={error}
          onRetry={retry}
        />
      ) : !data ? (
        <CoordinatorNotice tone="info">
          Choose filters and generate a report.
        </CoordinatorNotice>
      ) : (
        <>
          <div className="coord-range-banner">
            <span>
              <strong>{REPORT_TYPE_LABELS[data.type] || data.type}</strong> ·{" "}
              {formatRange(data.range)}
            </span>
            <span className="coord-muted">
              Generated {formatDateTime(data.generatedAt)}
            </span>
          </div>

          <SummaryCards fields={summaryFields} summary={data.summary} />

          {data.type === "appointment_flow" && (
            <AppointmentFlowReport breakdown={data.breakdown} />
          )}
          {data.type === "task_completion" && (
            <TaskCompletionReport breakdown={data.breakdown} />
          )}
          {data.type === "department_workload" && (
            <DepartmentWorkloadReport breakdown={data.breakdown} />
          )}

          <p className="coord-footnote">
            Reports are aggregate-only. Patient names, contact details, clinical
            notes, prescriptions and financial amounts are never included.
          </p>
        </>
      )}
    </div>
  );
}

export default CoordinatorReportsPage;
