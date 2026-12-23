import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Search } from "lucide-react";

import { listOutstandingInvoices } from "../../../services/billingService";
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
  { value: "all", label: "All collectible" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "overdue", label: "Overdue" },
  { value: "issued", label: "Issued" },
];

function BillingOutstandingPage() {
  const [invoices, setInvoices] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("dueDate");
  const [order, setOrder] = useState("asc");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    listOutstandingInvoices({ status, sort, order, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setInvoices(result.invoices || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load outstanding invoices.",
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
  }, [status, sort, order, query, page, retryKey]);

  const totalOutstanding = invoices.reduce(
    (sum, invoice) => sum + (Number(invoice.balance) || 0),
    0,
  );

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Outstanding payments"
        title="Collections queue"
        subtitle="Unpaid, partially paid and overdue invoices that still need collection or follow-up."
      >
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={() => {
            setLoading(true);
            setRetryKey((value) => value + 1);
          }}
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
              placeholder="Search invoice number, patient name, phone or email"
              aria-label="Search outstanding invoices"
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
              <option value="dueDate">Due date</option>
              <option value="issuedAt">Invoice date</option>
              <option value="balance">Balance</option>
              <option value="total">Invoice total</option>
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
              <option value="asc">Oldest / lowest first</option>
              <option value="desc">Newest / highest first</option>
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <BillingLoading label="Loading outstanding invoices..." />
      ) : error ? (
        <BillingError
          title="We could not load outstanding invoices"
          description={error}
          onRetry={() => {
            setLoading(true);
            setRetryKey((value) => value + 1);
          }}
        />
      ) : invoices.length === 0 ? (
        <section className="staff-panel">
          <BillingEmpty
            title="Nothing outstanding"
            description="Every issued invoice in this view is fully settled or no invoices match the filters."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="billing-queue-summary">
            <span>
              Showing page total outstanding
              <strong>{formatMoney(totalOutstanding)}</strong>
            </span>
          </div>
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
                        <span className="billing-table__muted billing-text-danger">
                          Overdue
                        </span>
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
                    </td>
                    <td>
                      <InvoiceStatusBadge status={invoice.status} />
                    </td>
                    <td>
                      <Link
                        className="staff-panel__link"
                        to={`/staff/billing/invoices/${invoice.id}`}
                      >
                        Collect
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
            label="outstanding invoices"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}
    </div>
  );
}

export default BillingOutstandingPage;
