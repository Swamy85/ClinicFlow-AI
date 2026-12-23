import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Search } from "lucide-react";

import { listBillingPayments } from "../../../services/billingService";
import {
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  Pagination,
  PaymentMethodBadge,
  PaymentStatusBadge,
} from "./BillingComponents";
import {
  PAYMENT_STATUS_LABELS,
  formatDateTime,
  formatMoney,
  getApiError,
  personName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const STATUS_FILTERS = [
  { value: "all", label: "All payments" },
  ...Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];

function BillingPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [scope, setScope] = useState("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    listBillingPayments({ status, scope, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setPayments(result.payments || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load payments."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [status, scope, query, page, retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Payments"
        title="Payment history"
        subtitle="Manual counter payments, receipts and refundable balances."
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
              placeholder="Search receipt, transaction reference, invoice or patient"
              aria-label="Search payments"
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
          <label className="billing-compact-field">
            <span>Scope</span>
            <select
              value={scope}
              onChange={(event) => {
                setScope(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">All payments</option>
              <option value="refundable">Refundable only</option>
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <BillingLoading label="Loading payments..." />
      ) : error ? (
        <BillingError
          title="We could not load payments"
          description={error}
          onRetry={retry}
        />
      ) : payments.length === 0 ? (
        <section className="staff-panel">
          <BillingEmpty
            title="No payments match these filters"
            description="Record a payment from an issued invoice to create a receipt."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th scope="col">Receipt</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Invoice</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Method</th>
                  <th scope="col">Status</th>
                  <th scope="col">Refundable</th>
                  <th scope="col">Recorded</th>
                  <th scope="col">
                    <span className="billing-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <Link
                        className="billing-table__link"
                        to={`/staff/billing/payments/${payment.id}`}
                      >
                        {payment.receiptNumber || "No receipt"}
                      </Link>
                      <span className="billing-table__muted">
                        {payment.transactionReference}
                      </span>
                    </td>
                    <td>
                      <span className="billing-table__strong">
                        {personName(payment.patient)}
                      </span>
                      <span className="billing-table__muted">
                        {payment.patient?.phone || "No phone"}
                      </span>
                    </td>
                    <td>
                      {payment.invoice ? (
                        <Link
                          className="billing-table__link"
                          to={`/staff/billing/invoices/${payment.invoice.id}`}
                        >
                          {payment.invoice.invoiceNumber}
                        </Link>
                      ) : (
                        "Not linked"
                      )}
                    </td>
                    <td>{formatMoney(payment.amount, payment.currency)}</td>
                    <td>
                      <PaymentMethodBadge method={payment.paymentMethod} />
                    </td>
                    <td>
                      <PaymentStatusBadge status={payment.status} />
                    </td>
                    <td>
                      <span className="billing-table__strong">
                        {formatMoney(
                          payment.refundableAmount,
                          payment.currency,
                        )}
                      </span>
                      {payment.refundedAmount > 0 && (
                        <span className="billing-table__muted">
                          Refunded{" "}
                          {formatMoney(
                            payment.refundedAmount,
                            payment.currency,
                          )}
                        </span>
                      )}
                    </td>
                    <td>{formatDateTime(payment.transactionAt)}</td>
                    <td>
                      <Link
                        className="staff-panel__link"
                        to={`/staff/billing/payments/${payment.id}`}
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
            label="payments"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}
    </div>
  );
}

export default BillingPaymentsPage;
