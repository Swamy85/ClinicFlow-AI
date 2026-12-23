import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Search } from "lucide-react";

import { listLabSamples } from "../../../services/labService";
import {
  LabEmpty,
  LabError,
  LabHeader,
  LabLoading,
  Pagination,
  SampleStatusBadge,
} from "./LabComponents";
import {
  formatDateTime,
  getApiError,
  personName,
} from "./labUtils";
import "../StaffPages.css";
import "./LabPages.css";

const SAMPLE_FILTERS = [
  { value: "", label: "All active samples" },
  { value: "collected", label: "Collected" },
  { value: "received", label: "Received" },
  { value: "processing", label: "Processing" },
  { value: "processed", label: "Processed" },
  { value: "rejected", label: "Rejected" },
  { value: "recollection_required", label: "Recollection required" },
];

function LabSamplesPage() {
  const [samples, setSamples] = useState([]);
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

    listLabSamples({ status: status || undefined, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setSamples(result.samples || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load laboratory samples."),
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
        eyebrow="Sample tracking"
        title="Samples"
        subtitle="Every sample attempt is preserved. Recollections create a new linked sample instead of overwriting history."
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
              placeholder="Search sample ID, order or patient"
              aria-label="Search laboratory samples"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>

        <div className="lab-filter-row">
          <label className="lab-compact-field">
            <span>Sample status</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              {SAMPLE_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <LabLoading label="Loading samples..." />
      ) : error ? (
        <LabError title="We could not load the samples" description={error} onRetry={retry} />
      ) : samples.length === 0 ? (
        <section className="staff-panel">
          <LabEmpty
            title="No samples found"
            description="Collect a sample from an eligible order to start the laboratory workflow."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="lab-table-wrap">
            <table className="lab-table">
              <thead>
                <tr>
                  <th scope="col">Sample</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Test</th>
                  <th scope="col">Type</th>
                  <th scope="col">Attempt</th>
                  <th scope="col">Collected</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="lab-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {samples.map((sample) => (
                  <tr key={sample.id}>
                    <td>
                      <span className="lab-table__strong">
                        {sample.sampleIdentifier}
                      </span>
                      <span className="lab-table__muted">
                        {sample.order?.orderNumber || "Order unavailable"}
                      </span>
                    </td>
                    <td>{personName(sample.order?.patient)}</td>
                    <td>{sample.testName || "Test unavailable"}</td>
                    <td>{sample.sampleType}</td>
                    <td>{sample.attempt}</td>
                    <td>{formatDateTime(sample.collectedAt)}</td>
                    <td>
                      <SampleStatusBadge status={sample.status} />
                    </td>
                    <td>
                      {sample.orderId && (
                        <Link
                          className="staff-panel__link"
                          to={`/staff/lab/orders/${sample.orderId}`}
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
            label="samples"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}
    </div>
  );
}

export default LabSamplesPage;
