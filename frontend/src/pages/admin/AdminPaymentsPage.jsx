import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";

import { listAdminPayments } from "../../services/adminFinanceService";
import {
  AdminFinanceHeader,
  AdminRangeFilter,
  BillingEmpty,
  BillingError,
  BillingLoading,
  BillingNotice,
  Pagination,
  PaymentMethodBadge,
  PaymentStatusBadge,
} from "./AdminFinanceComponents";
import { rangeQueryFromState } from "./adminFinanceUtils";
import {
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_STATUS_LABELS,
  formatDateTime,
  formatMoney,
  personName,
} from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  ...Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

function AdminPaymentsPage() {
  const [range, setRange] = useState({ value: "30", from: "", to: "" });
  const [status, setStatus] = useState("all");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const query = rangeQueryFromState(range);

  useEffect(() => {
    if (!query) {
      return undefined;
    }

    let isCurrent = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const result = await listAdminPayments({
          status,
          paymentMethod,
          q,
          page,
          limit: 20,
          ...query,
        });
        if (isCurrent) setData(result);
      } catch (requestError) {
        if (isCurrent) {
          setError(
            requestError?.response?.data?.message ||
              "Please check your connection and try again.",
          );
        }
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    load();

    return () => {
      isCurrent = false;
    };
    // Range primitives are intentional request dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, paymentMethod, q, page, retryKey, range.value, range.from, range.to]);

  return (
    <div className="staff-page admin-page admin-finance-page">
      <AdminFinanceHeader
        eyebrow="Financial management"
        title="Payment management"
        subtitle="Review actual payment transactions by reference, status, method and date. Pending or failed payments are never treated as collected."
        onRefresh={() => setRetryKey((value) => value + 1)}
        loading={loading}
      >
        <AdminRangeFilter
          value={range.value}
          from={range.from}
          to={range.to}
          onChange={(next) => {
            setPage(1);
            setRange(next);
          }}
        />
      </AdminFinanceHeader>

      <div className="admin-finance-filterbar">
        <form
          className="billing-searchbar"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQ(searchInput.trim());
          }}
        >
          <label className="billing-search-input">
            <Search size={15} aria-hidden="true" />
            <span className="billing-sr-only">Search payments</span>
            <input
              type="search"
              value={searchInput}
              placeholder="Transaction reference, receipt or invoice"
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </label>
          <button type="submit" className="staff-button staff-button--primary">Search</button>
        </form>

        <label className="admin-range">
          <span>Status</span>
          <select
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label className="admin-range">
          <span>Method</span>
          <select
            value={paymentMethod}
            onChange={(event) => {
              setPage(1);
              setPaymentMethod(event.target.value);
            }}
          >
            <option value="">All methods</option>
            {PAYMENT_METHOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      {!query ? (
        <BillingNotice tone="info">Choose both a start and end date to load a custom period.</BillingNotice>
      ) : loading && !data ? (
        <BillingLoading label="Loading payments..." />
      ) : error ? (
        <BillingError title="We could not load payments" description={error} onRetry={() => setRetryKey((value) => value + 1)} />
      ) : (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Payment transactions</h3>
              <p className="staff-panel__subtitle">
                {data?.pagination?.total ?? 0} payment records in the selected period and filters.
              </p>
            </div>
          </div>

          {(data?.payments || []).length === 0 ? (
            <BillingEmpty title="No payments matched" description="Try a different reference, status, method or date range." />
          ) : (
            <>
              <div className="billing-table-wrap">
                <table className="billing-table admin-finance-table">
                  <thead>
                    <tr>
                      <th scope="col">Reference</th>
                      <th scope="col">Patient</th>
                      <th scope="col">Invoice</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Method</th>
                      <th scope="col">Status</th>
                      <th scope="col">Transaction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          <Link className="billing-table__link" to={`/admin/finance/payments/${payment.id}`}>
                            {payment.transactionReference}
                          </Link>
                          {payment.receiptNumber && (
                            <span className="billing-table__muted">{payment.receiptNumber}</span>
                          )}
                        </td>
                        <td>{personName(payment.patient)}</td>
                        <td>{payment.invoice?.invoiceNumber || "Unlinked"}</td>
                        <td><span className="billing-table__strong">{formatMoney(payment.amount, payment.currency)}</span></td>
                        <td><PaymentMethodBadge method={payment.paymentMethod} /></td>
                        <td><PaymentStatusBadge status={payment.status} /></td>
                        <td>{formatDateTime(payment.transactionAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination pagination={data.pagination} onPageChange={setPage} label="payments" />
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default AdminPaymentsPage;
