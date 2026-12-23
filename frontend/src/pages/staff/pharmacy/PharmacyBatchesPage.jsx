import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";

import { listPharmacyBatches } from "../../../services/pharmacyService";
import {
  BatchStatusBadge,
  Pagination,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
} from "./PharmacyComponents";
import { getApiError } from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

const STATUS_FILTERS = [
  { value: "all", label: "All batches" },
  { value: "active", label: "Active" },
  { value: "near_expiry", label: "Near expiry" },
  { value: "expired", label: "Expired" },
  { value: "depleted", label: "Depleted" },
];

function PharmacyBatchesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const medicineId = searchParams.get("medicineId") || "";
  const [batches, setBatches] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listPharmacyBatches({ medicineId, status, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setBatches(result.batches || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load batches."));
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [medicineId, status, query, page, retryKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Inventory"
        title="Medicine batches"
        subtitle="Every batch tracks its own remaining quantity and expiry date."
      >
        <Link className="staff-button staff-button--secondary" to="/staff/pharmacy/inventory">
          <ArrowLeft size={14} aria-hidden="true" />
          Inventory
        </Link>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retry}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </PharmacyHeader>

      {medicineId && (
        <section className="staff-panel pharmacy-inline-notice">
          <span>
            Showing batches for one medicine.{" "}
            <button
              type="button"
              className="pharmacy-link"
              onClick={() => {
                setPage(1);
                setSearchParams({});
              }}
            >
              Show all batches
            </button>
          </span>
        </section>
      )}

      <section className="staff-panel pharmacy-toolbar">
        <form className="pharmacy-searchbar" onSubmit={submitSearch} role="search">
          <div className="pharmacy-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search batch number or medicine"
              aria-label="Search batches"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>
        <div className="pharmacy-filter-row">
          <label className="pharmacy-compact-field">
            <span>Batch status</span>
            <select
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value);
              }}
            >
              {STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <PharmacyLoading label="Loading batches..." />
      ) : error ? (
        <PharmacyError
          title="We could not load batches"
          description={error}
          onRetry={retry}
        />
      ) : batches.length === 0 ? (
        <section className="staff-panel">
          <PharmacyEmpty
            title="No batches match these filters"
            description="Receive stock against a medicine to create a batch."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Medicine batches with remaining stock and expiry status
              </caption>
              <thead>
                <tr>
                  <th scope="col">Batch</th>
                  <th scope="col">Medicine</th>
                  <th scope="col">Received</th>
                  <th scope="col">Remaining</th>
                  <th scope="col">Expiry</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="pharmacy-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id}>
                    <td>
                      <Link
                        className="pharmacy-link"
                        to={`/staff/pharmacy/batches/${batch.id}`}
                      >
                        {batch.batchNumber}
                      </Link>
                      {batch.supplierReference && (
                        <span className="pharmacy-table__muted">
                          {batch.supplierReference}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="pharmacy-table__strong">
                        {batch.medicine?.name || "Medicine"}
                      </span>
                      <span className="pharmacy-table__muted">
                        {batch.medicine?.strength || "Strength not recorded"}
                      </span>
                    </td>
                    <td>{batch.receivedQuantity}</td>
                    <td className="pharmacy-table__strong">
                      {batch.remainingQuantity}
                    </td>
                    <td>
                      {batch.expiryDate}
                      {batch.daysToExpiry !== null && (
                        <span className="pharmacy-table__muted">
                          {batch.daysToExpiry < 0
                            ? `${Math.abs(batch.daysToExpiry)} days expired`
                            : `${batch.daysToExpiry} days remaining`}
                        </span>
                      )}
                    </td>
                    <td>
                      <BatchStatusBadge status={batch.status} />
                    </td>
                    <td>
                      <Link
                        className="staff-button staff-button--secondary staff-button--small"
                        to={`/staff/pharmacy/batches/${batch.id}`}
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            label="batches"
          />
        </section>
      )}
    </div>
  );
}

export default PharmacyBatchesPage;
