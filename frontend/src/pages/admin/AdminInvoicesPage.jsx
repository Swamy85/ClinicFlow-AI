import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";

import { listAdminInvoices } from "../../services/adminFinanceService";
import {
  AdminFinanceHeader,
  AdminRangeFilter,
  BillingEmpty,
  BillingError,
  BillingLoading,
  BillingNotice,
  InvoiceStatusBadge,
  Pagination,
} from "./AdminFinanceComponents";
import { rangeQueryFromState } from "./adminFinanceUtils";
import {
  INVOICE_STATUS_LABELS,
  formatDate,
  formatMoney,
  personName,
} from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  ...Object.entries(INVOICE_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

function AdminInvoicesPage() {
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
        const result = await listAdminInvoices({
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

  const updateRange = (next) => {
    setPage(1);
    setRange(next);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  return (
    <div className="staff-page admin-page admin-finance-page">
      <AdminFinanceHeader
        eyebrow="Financial management"
        title="Invoice management"
        subtitle="Search issued invoices by invoice number or patient, review balances and open line-item details. Historical invoices are read-only."
        onRefresh={() => setRetryKey((value) => value + 1)}
        loading={loading}
      >
        <AdminRangeFilter value={range.value} from={range.from} to={range.to} onChange={updateRange} />
      </AdminFinanceHeader>

      <div className="admin-finance-filterbar">
        <form className="billing-searchbar" onSubmit={submitSearch} role="search">
          <label className="billing-search-input">
            <Search size={15} aria-hidden="true" />
            <span className="billing-sr-only">Search invoices</span>
            <input
              type="search"
              value={searchInput}
              placeholder="Invoice number or patient"
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </label>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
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
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!query ? (
        <BillingNotice tone="info">Choose both a start and end date to load a custom period.</BillingNotice>
      ) : loading && !data ? (
        <BillingLoading label="Loading invoices..." />
      ) : error ? (
        <BillingError title="We could not load invoices" description={error} onRetry={() => setRetryKey((value) => value + 1)} />
      ) : (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Invoices</h3>
              <p className="staff-panel__subtitle">
                {data?.pagination?.total ?? 0} invoices in the selected period and filters.
              </p>
            </div>
          </div>

          {(data?.invoices || []).length === 0 ? (
            <BillingEmpty title="No invoices matched" description="Try a different search term, status or date range." />
          ) : (
            <>
              <div className="billing-table-wrap">
                <table className="billing-table admin-finance-table">
                  <thead>
                    <tr>
                      <th scope="col">Invoice</th>
                      <th scope="col">Patient</th>
                      <th scope="col">Status</th>
                      <th scope="col">Issued</th>
                      <th scope="col">Due</th>
                      <th scope="col">Total</th>
                      <th scope="col">Paid</th>
                      <th scope="col">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((invoice) => (
                      <tr key={invoice.id}>
                        <td>
                          <Link className="billing-table__link" to={`/admin/finance/invoices/${invoice.id}`}>
                            {invoice.invoiceNumber}
                          </Link>
                        </td>
                        <td>
                          <span className="billing-table__strong">{personName(invoice.patient)}</span>
                        </td>
                        <td><InvoiceStatusBadge status={invoice.status} /></td>
                        <td>{formatDate(invoice.issuedAt)}</td>
                        <td>{formatDate(invoice.dueDate)}</td>
                        <td>{formatMoney(invoice.total, invoice.currency)}</td>
                        <td>{formatMoney(invoice.amountPaid, invoice.currency)}</td>
                        <td>
                          <span className={invoice.balance > 0 ? "billing-table__strong" : undefined}>
                            {formatMoney(invoice.balance, invoice.currency)}
                          </span>
                          {invoice.overdue && <span className="billing-text-danger"> Overdue</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination pagination={data.pagination} onPageChange={setPage} label="invoices" />
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default AdminInvoicesPage;
