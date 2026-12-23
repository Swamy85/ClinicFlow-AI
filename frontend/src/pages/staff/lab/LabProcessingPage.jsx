import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Search } from "lucide-react";

import { listLabProcessing } from "../../../services/labService";
import {
  LabEmpty,
  LabError,
  LabHeader,
  LabLoading,
  Pagination,
} from "./LabComponents";
import {
  formatDateTime,
  getApiError,
  personName,
} from "./labUtils";
import "../StaffPages.css";
import "./LabPages.css";

function LabProcessingPage() {
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listLabProcessing({ status: status || undefined, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setRecords(result.processing || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load laboratory processing records.",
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
  }, [status, query, page, retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  return (
    <div className="staff-page">
      <LabHeader
        eyebrow="Test processing"
        title="Processing"
        subtitle="A sample can start processing once it has been collected or received. Completed processing unlocks result entry."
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
      </LabHeader>

      <section className="staff-panel lab-toolbar">
        <form
          className="lab-searchbar"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <div className="lab-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by order number"
              aria-label="Search processing records"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>

        <div className="lab-filter-row">
          <label className="lab-compact-field">
            <span>Processing status</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All processing records</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <LabLoading label="Loading processing records..." />
      ) : error ? (
        <LabError title="We could not load processing" description={error} onRetry={retry} />
      ) : records.length === 0 ? (
        <section className="staff-panel">
          <LabEmpty
            title="No processing records"
            description="Start processing from an order with a collected or received sample."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="lab-table-wrap">
            <table className="lab-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Test</th>
                  <th scope="col">Started</th>
                  <th scope="col">Completed</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="lab-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>{record.order?.orderNumber || "Order unavailable"}</td>
                    <td>{personName(record.order?.patient)}</td>
                    <td>{record.testName || "Test unavailable"}</td>
                    <td>{formatDateTime(record.startedAt)}</td>
                    <td>{record.completedAt ? formatDateTime(record.completedAt) : "In progress"}</td>
                    <td>
                      <span
                        className={`staff-badge staff-badge--${
                          record.status === "completed"
                            ? "completed"
                            : "in-progress"
                        }`}
                      >
                        {record.status === "completed"
                          ? "Completed"
                          : "In progress"}
                      </span>
                    </td>
                    <td>
                      {record.orderId && (
                        <Link
                          className="staff-panel__link"
                          to={`/staff/lab/orders/${record.orderId}`}
                        >
                          Open order
                          <ArrowRight size={12} aria-hidden="true" />
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            label="processing records"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}
    </div>
  );
}

export default LabProcessingPage;
