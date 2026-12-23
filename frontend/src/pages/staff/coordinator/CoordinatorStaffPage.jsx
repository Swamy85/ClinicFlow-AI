import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, Search } from "lucide-react";

import { listCoordinatorStaff } from "../../../services/coordinatorService";
import {
  CoordinatorEmpty,
  CoordinatorError,
  CoordinatorHeader,
  CoordinatorLoading,
  Pagination,
  StaffStatusBadge,
} from "./CoordinatorComponents";
import {
  DEPARTMENT_OPTIONS,
  formatDate,
  getApiError,
} from "./coordinatorUtils";
import "../StaffPages.css";
import "./CoordinatorPages.css";

const STATUS_OPTIONS = [
  { value: "active", label: "Active staff" },
  { value: "inactive", label: "Inactive staff" },
  { value: "suspended", label: "Suspended staff" },
  { value: "pending_verification", label: "Pending verification" },
  { value: "all", label: "All staff" },
];

function CoordinatorStaffPage() {
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    q: "",
    department: "",
    status: "active",
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listCoordinatorStaff({ ...filters, page, limit: 20 })
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load the staff directory.",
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
  }, [filters, page, retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const applySearch = (event) => {
    event.preventDefault();
    setPage(1);
    setFilters((current) => ({ ...current, q: searchInput.trim() }));
  };

  const resetFilters = () => {
    setSearchInput("");
    setPage(1);
    setFilters({ q: "", department: "", status: "active" });
  };

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const staff = data?.staff || [];

  return (
    <div className="staff-page">
      <CoordinatorHeader
        eyebrow="Clinic coordination"
        title="Staff directory"
        subtitle="Browse operational staff by department, workload and account status. Only active operational staff can receive tasks."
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

      <section className="staff-panel coord-filter-panel" aria-label="Staff filters">
        <form className="coord-searchbar" onSubmit={applySearch}>
          <span className="coord-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search staff by name"
              aria-label="Search staff by name"
              maxLength={100}
            />
          </span>
          <button type="submit" className="staff-button staff-button--secondary">
            Search
          </button>
        </form>
        <div className="coord-filter-row">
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
          <label className="coord-compact-field">
            <span>Account status</span>
            <select
              value={filters.status}
              onChange={(event) => updateFilter("status", event.target.value)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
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
        <CoordinatorLoading label="Loading staff directory..." />
      ) : error ? (
        <CoordinatorError
          title="We could not load the staff directory"
          description={error}
          onRetry={retry}
        />
      ) : (
        <section className="staff-panel staff-panel--flush">
          <div className="staff-panel__header coord-panel-header">
            <h3 className="staff-panel__title">
              Operational staff
              <small>
                Showing {staff.length} of {data?.pagination?.total ?? 0} staff members
              </small>
            </h3>
          </div>

          {staff.length === 0 ? (
            <CoordinatorEmpty
              title="No staff match these filters"
              description="Try a different name, department or account status."
            />
          ) : (
            <>
              <div className="coord-table-wrap">
                <table className="coord-table">
                  <thead>
                    <tr>
                      <th scope="col">Staff member</th>
                      <th scope="col">Designation</th>
                      <th scope="col">Department</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="coord-number-col">
                        Open tasks
                      </th>
                      <th scope="col" className="coord-number-col">
                        Overdue
                      </th>
                      <th scope="col">Joined</th>
                      <th scope="col">
                        <span className="staff-sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {staff.map((member) => (
                      <tr key={member.id}>
                        <td>
                          <span className="coord-person">
                            <strong>{member.fullName}</strong>
                            <small>{member.designationLabel}</small>
                          </span>
                        </td>
                        <td>{member.designationLabel}</td>
                        <td>
                          {member.departmentLabel || (
                            <span className="coord-muted">Not operational</span>
                          )}
                        </td>
                        <td>
                          <StaffStatusBadge status={member.status} />
                        </td>
                        <td className="coord-number-col">{member.openTasks}</td>
                        <td className="coord-number-col">
                          <span
                            className={
                              member.overdueTasks > 0 ? "coord-urgent-text" : ""
                            }
                          >
                            {member.overdueTasks}
                          </span>
                        </td>
                        <td className="coord-nowrap">
                          {formatDate(member.joinedAt)}
                        </td>
                        <td className="coord-actions-col">
                          {member.assignable && member.status === "active" ? (
                            <Link
                              className="staff-button staff-button--secondary staff-button--small"
                              to={`/staff/coordinator/tasks?create=1&assigneeId=${
                                member.id
                              }${member.department ? `&department=${member.department}` : ""}`}
                            >
                              Assign task
                            </Link>
                          ) : (
                            <span className="coord-muted">Not assignable</span>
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
                label="staff"
              />
            </>
          )}
        </section>
      )}

      <p className="coord-footnote">
        Directory access is limited to staff accounts. Contact details and
        credentials are never exposed through the coordination workspace.
      </p>
    </div>
  );
}

export default CoordinatorStaffPage;
