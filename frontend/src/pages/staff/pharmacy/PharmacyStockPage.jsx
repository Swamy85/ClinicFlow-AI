import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";

import { listPharmacyStockTransactions } from "../../../services/pharmacyService";
import {
  Pagination,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
} from "./PharmacyComponents";
import {
  STOCK_TRANSACTION_LABELS,
  STOCK_TRANSACTION_OPTIONS,
  formatDateTime,
  getApiError,
  labelFor,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

function PharmacyStockPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const medicineId = searchParams.get("medicineId") || "";
  const batchId = searchParams.get("batchId") || "";
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [type, setType] = useState("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listPharmacyStockTransactions({
      medicineId,
      batchId,
      type,
      q: query,
      page,
      limit: 20,
    })
      .then((result) => {
        if (!isCurrent) return;
        setTransactions(result.transactions || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load the ledger."));
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [medicineId, batchId, type, query, page, retryKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const hasScope = Boolean(medicineId) || Boolean(batchId);

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Inventory"
        title="Stock ledger"
        subtitle="Append-only record of stock receipts, dispensing, adjustments and removals."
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

      {hasScope && (
        <section className="staff-panel pharmacy-inline-notice">
          <span>
            Showing a filtered ledger view.{" "}
            <button
              type="button"
              className="pharmacy-link"
              onClick={() => {
                setPage(1);
                setSearchParams({});
              }}
            >
              Clear scope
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
              placeholder="Search medicine, batch or reference"
              aria-label="Search stock movements"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>
        <div className="pharmacy-filter-row">
          <label className="pharmacy-compact-field">
            <span>Movement type</span>
            <select
              value={type}
              onChange={(event) => {
                setPage(1);
                setType(event.target.value);
              }}
            >
              <option value="all">All movements</option>
              {STOCK_TRANSACTION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <PharmacyLoading label="Loading stock ledger..." />
      ) : error ? (
        <PharmacyError
          title="We could not load the stock ledger"
          description={error}
          onRetry={retry}
        />
      ) : transactions.length === 0 ? (
        <section className="staff-panel">
          <PharmacyEmpty
            title="No stock movements match these filters"
            description="Receipts, adjustments and dispensing events will appear here."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Append-only pharmacy stock ledger
              </caption>
              <thead>
                <tr>
                  <th scope="col">Recorded</th>
                  <th scope="col">Medicine</th>
                  <th scope="col">Batch</th>
                  <th scope="col">Movement</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Balance after</th>
                  <th scope="col">Recorded by</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td>{formatDateTime(transaction.createdAt)}</td>
                    <td>
                      <Link
                        className="pharmacy-link"
                        to={`/staff/pharmacy/inventory/${transaction.medicine?.id}`}
                      >
                        {transaction.medicine?.name || "Medicine"}
                      </Link>
                      <span className="pharmacy-table__muted">
                        {transaction.medicine?.strength || "Strength not recorded"}
                      </span>
                    </td>
                    <td>
                      {transaction.batch?.id ? (
                        <Link
                          className="pharmacy-link"
                          to={`/staff/pharmacy/batches/${transaction.batch.id}`}
                        >
                          {transaction.batch.batchNumber || "Batch"}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {labelFor(STOCK_TRANSACTION_LABELS, transaction.type)}
                      <span className="pharmacy-table__muted">
                        {transaction.reason}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`pharmacy-direction pharmacy-direction--${transaction.direction}`}
                      >
                        {transaction.direction === "out" ? "−" : "+"}
                        {transaction.quantity}
                      </span>
                    </td>
                    <td>{transaction.batchBalanceAfter}</td>
                    <td>{transaction.actor?.name || "Pharmacist"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            label="movements"
          />
        </section>
      )}
    </div>
  );
}

export default PharmacyStockPage;
