import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FilePlus2, RefreshCw, Search } from "lucide-react";

import { listBillingInvoices } from "../../../services/billingService";
import {
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  InvoiceStatusBadge,
  Pagination,
} from "./BillingComponents";
import {
  formatDate,
  formatMoney,
  getApiError,
  personName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const STATUS_FILTERS = [
  { value: "all", label: "All invoices" },
  { value: "draft", label: "Draft" },
  { value: "issued", label: "Issued" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
  { value: "refunded", label: "Refunded" },
  { value: "cancelled", label: "Cancelled" },
];

const SORT_OPTIONS = [
  { value: "issuedAt", label: "Invoice date" },
  { value: "dueDate", label: "Due date" },
  { value: "total", label: "Invoice total" },
  { value: "balance", label: "Balance" },
];

function BillingInvoicesPage() {
  const [invoices, setInvoices] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("issuedAt");
  const [order, setOrder] = useState("desc");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listBillingInvoices({ status, sort, order, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setInvoices(result.invoices || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load the invoices."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [status, sort, order, query, page, retryKey]);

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
      <BillingHeader
        eyebrow="Invoices"
        title="Invoice register"
        subtitle="Every draft, issued, paid and refunded invoice in one place."
      >
        <Link
          className="staff-button staff-button--primary"
          to="/staff/billing/invoices/new"
        >
          <FilePlus2 size={14} aria-hidden="true" />
          New invoice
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
      </BillingHeader>

      <section className="staff-panel billing-toolbar">
        <form className="billing-searchbar" onSubmit={submitSearch} role="search">
          <div className="billing-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search invoice number, patient name, phone or email"
              aria-label="Search invoices"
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
            <span>Sort by</span>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="billing-compact-field">
            <span>Order</span>
            <select
              value={order}
              onChange={(event) => {
                setOrder(event.target.value);
                setPage(1);
              }}
            >
              <option value="desc">Newest / highest first</option>
              <option value="asc">Oldest / lowest first</option>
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
        <BillingLoading label="Loading invoices..." />
      ) : error ? (
        <BillingError
          title="We could not load the invoices"
          description={error}
          onRetry={retry}
        />
      ) : invoices.length === 0 ? (
        <section className="staff-panel">
          <BillingEmpty
            title="No invoices match these filters"
            description="Create an invoice from a completed consultation, laboratory order or manual charge."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Issued</th>
                  <th scope="col">Due</th>
                  <th scope="col">Total</th>
                  <th scope="col">Balance</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="billing-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <Link
                        className="billing-table__link"
                        to={`/staff/billing/invoices/${invoice.id}`}
                      >
                        {invoice.invoiceNumber}
                      </Link>
                      {invoice.overdue && (
                        <span className="billing-table__muted">Overdue</span>
                      )}
                    </td>
                    <td>
                      <span className="billing-table__strong">
                        {personName(invoice.patient)}
                      </span>
                      <span className="billing-table__muted">
                        {invoice.patient?.phone || "No phone"}
                      </span>
                    </td>
                    <td>{formatDate(invoice.issuedAt)}</td>
                    <td>{formatDate(invoice.dueDate)}</td>
                    <td>{formatMoney(invoice.total, invoice.currency)}</td>
                    <td>
                      <span className="billing-table__strong">
                        {formatMoney(invoice.balance, invoice.currency)}
                      </span>
                      {invoice.refundedAmount > 0 && (
                        <span className="billing-table__muted">
                          Refunded{" "}
                          {formatMoney(invoice.refundedAmount, invoice.currency)}
                        </span>
                      )}
                    </td>
                    <td>
                      <InvoiceStatusBadge status={invoice.status} />
                    </td>
                    <td>
                      <Link
                        className="staff-panel__link"
                        to={`/staff/billing/invoices/${invoice.id}`}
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
            label="invoices"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}
    </div>
  );
}

export default BillingInvoicesPage;
