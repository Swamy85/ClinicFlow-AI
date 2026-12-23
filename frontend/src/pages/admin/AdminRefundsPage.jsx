import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";

import { listAdminRefunds } from "../../services/adminFinanceService";
import {
  AdminFinanceHeader,
  AdminRangeFilter,
  BillingEmpty,
  BillingError,
  BillingLoading,
  BillingNotice,
  Pagination,
  RefundStatusBadge,
} from "./AdminFinanceComponents";
import { rangeQueryFromState } from "./adminFinanceUtils";
import {
  REFUND_STATUS_LABELS,
  formatDateTime,
  formatMoney,
  personName,
} from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  ...Object.entries(REFUND_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

function AdminRefundsPage() {
  const [range, setRange] = useState({ value: "30", from: "", to: "" });
  const [status, setStatus] = useState("all");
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
        const result = await listAdminRefunds({
          status,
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
  }, [status, q, page, retryKey, range.value, range.from, range.to]);

  return (
    <div className="staff-page admin-page admin-finance-page">
      <AdminFinanceHeader
        eyebrow="Financial management"
        title="Refund management"
        subtitle="Track refund requests from approval through manual processing. Completed refunds reduce net collections only after the existing workflow confirms completion."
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
            <span className="billing-sr-only">Search refunds</span>
            <input
              type="search"
              value={searchInput}
              placeholder="Refund number or patient"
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
      </div>

      {!query ? (
        <BillingNotice tone="info">Choose both a start and end date to load a custom period.</BillingNotice>
      ) : loading && !data ? (
        <BillingLoading label="Loading refunds..." />
      ) : error ? (
        <BillingError title="We could not load refunds" description={error} onRetry={() => setRetryKey((value) => value + 1)} />
      ) : (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Refund requests</h3>
              <p className="staff-panel__subtitle">
                {data?.pagination?.total ?? 0} refund records in the selected period and filters.
              </p>
            </div>
          </div>

          {(data?.refunds || []).length === 0 ? (
            <BillingEmpty title="No refunds matched" description="Try a different refund number, status or date range." />
          ) : (
            <>
              <div className="billing-table-wrap">
                <table className="billing-table admin-finance-table">
                  <thead>
                    <tr>
                      <th scope="col">Refund</th>
                      <th scope="col">Patient</th>
                      <th scope="col">Invoice</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Status</th>
                      <th scope="col">Requested</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.refunds.map((refund) => (
                      <tr key={refund.id}>
                        <td>
                          <Link className="billing-table__link" to={`/admin/finance/refunds/${refund.id}`}>
                            {refund.refundNumber}
                          </Link>
                        </td>
                        <td>{personName(refund.patient)}</td>
                        <td>{refund.invoice?.invoiceNumber || "Unlinked"}</td>
                        <td><span className="billing-table__strong">{formatMoney(refund.amount, refund.currency)}</span></td>
                        <td><RefundStatusBadge status={refund.status} /></td>
                        <td>{formatDateTime(refund.requestedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination pagination={data.pagination} onPageChange={setPage} label="refunds" />
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default AdminRefundsPage;
