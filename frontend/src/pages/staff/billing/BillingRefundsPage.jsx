import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Search } from "lucide-react";

import { listBillingRefunds } from "../../../services/billingService";
import {
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  Pagination,
  RefundStatusBadge,
} from "./BillingComponents";
import {
  REFUND_STATUS_LABELS,
  formatDateTime,
  formatMoney,
  getApiError,
  personName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const STATUS_FILTERS = [
  { value: "all", label: "All refunds" },
  ...Object.entries(REFUND_STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];

function BillingRefundsPage() {
  const [refunds, setRefunds] = useState([]);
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
    listBillingRefunds({ status, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setRefunds(result.refunds || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load refunds."));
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
      <BillingHeader
        eyebrow="Refunds"
        title="Refund workflow"
        subtitle="Requests move through approval, manual processing and completion. Approval alone never transfers money."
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
      </BillingHeader>

      <section className="staff-panel billing-toolbar">
        <form
          className="billing-searchbar"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <div className="billing-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search refund number or patient"
              aria-label="Search refunds"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>

        <div className="billing-filter-row">
          <label className="billing-compact-field">
            <span>Status</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              {STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {(status !== "all" || query) && (
            <button
              type="button"
              className="staff-button staff-button--ghost staff-button--small"
              onClick={() => {
                setStatus("all");
                setSearch("");
                setQuery("");
                setPage(1);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <BillingLoading label="Loading refunds..." />
      ) : error ? (
        <BillingError
          title="We could not load refunds"
          description={error}
          onRetry={retry}
        />
      ) : refunds.length === 0 ? (
        <section className="staff-panel">
          <BillingEmpty
            title="No refunds match these filters"
            description="Refund requests are created from a recorded payment."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th scope="col">Refund</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Requested</th>
                  <th scope="col">Requested by</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="billing-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {refunds.map((refund) => (
                  <tr key={refund.id}>
                    <td>
                      <Link
                        className="billing-table__link"
                        to={`/staff/billing/refunds/${refund.id}`}
                      >
                        {refund.refundNumber}
                      </Link>
                      {refund.reason && (
                        <span className="billing-table__muted">
                          {refund.reason}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="billing-table__strong">
                        {personName(refund.patient)}
                      </span>
                      <span className="billing-table__muted">
                        {refund.patient?.phone || "No phone"}
                      </span>
                    </td>
                    <td>
                      {refund.payment ? (
                        <Link
                          className="billing-table__link"
                          to={`/staff/billing/payments/${refund.payment.id}`}
                        >
                          {refund.payment.receiptNumber || "Payment"}
                        </Link>
                      ) : (
                        "Not linked"
                      )}
                    </td>
                    <td>
                      {formatMoney(refund.amount, refund.currency)}
                    </td>
                    <td>{formatDateTime(refund.requestedAt)}</td>
                    <td>{refund.requestedBy?.name || "Staff"}</td>
                    <td>
                      <RefundStatusBadge status={refund.status} />
                    </td>
                    <td>
                      <Link
                        className="staff-panel__link"
                        to={`/staff/billing/refunds/${refund.id}`}
                      >
                        Open
                        <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            label="refunds"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}
    </div>
  );
}

export default BillingRefundsPage;
