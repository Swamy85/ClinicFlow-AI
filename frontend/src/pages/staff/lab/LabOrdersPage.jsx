import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Search } from "lucide-react";

import { listLabOrders } from "../../../services/labService";
import {
  LabEmpty,
  LabError,
  LabHeader,
  LabLoading,
  OrderStatusBadge,
  Pagination,
  PriorityBadge,
} from "./LabComponents";
import {
  doctorName,
  formatDateTime,
  getApiError,
  personName,
} from "./labUtils";
import "../StaffPages.css";
import "./LabPages.css";

const STATUS_FILTERS = [
  { value: "all", label: "All orders" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "completed", label: "Completed" },
  { value: "verification", label: "Awaiting verification" },
];

const PRIORITY_FILTERS = [
  { value: "", label: "Any priority" },
  { value: "routine", label: "Routine" },
  { value: "urgent", label: "Urgent" },
  { value: "stat", label: "STAT" },
];

function LabOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listLabOrders({ status, priority, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setOrders(result.orders || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load the laboratory orders.",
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
  }, [status, priority, query, page, retryKey]);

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
      <LabHeader
        eyebrow="Laboratory orders"
        title="Lab orders"
        subtitle="Track doctor-created orders from sample collection through result verification."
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
        <form className="lab-searchbar" onSubmit={submitSearch} role="search">
          <div className="lab-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order number, patient or doctor"
              aria-label="Search laboratory orders"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>

        <div className="lab-filter-row">
          <label className="lab-compact-field">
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

          <label className="lab-compact-field">
            <span>Priority</span>
            <select
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value);
                setPage(1);
              }}
            >
              {PRIORITY_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {(status !== "all" || priority || query) && (
            <button
              type="button"
              className="staff-button staff-button--ghost staff-button--small"
              onClick={() => {
                setStatus("all");
                setPriority("");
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
        <LabLoading label="Loading laboratory orders..." />
      ) : error ? (
        <LabError title="We could not load the orders" description={error} onRetry={retry} />
      ) : orders.length === 0 ? (
        <section className="staff-panel">
          <LabEmpty
            title="No orders match these filters"
            description="Try a different status, priority or search term. Doctors create new laboratory orders from their consultation workspace."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="lab-table-wrap">
            <table className="lab-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Ordering doctor</th>
                  <th scope="col">Tests</th>
                  <th scope="col">Priority</th>
                  <th scope="col">Status</th>
                  <th scope="col">Ordered</th>
                  <th scope="col">
                    <span className="lab-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link
                        className="lab-table__link"
                        to={`/staff/lab/orders/${order.id}`}
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td>
                      <span className="lab-table__strong">
                        {personName(order.patient)}
                      </span>
                      <span className="lab-table__muted">
                        {order.patient?.phone || "No phone"}
                      </span>
                    </td>
                    <td>{doctorName(order.doctor)}</td>
                    <td>
                      <span className="lab-table__strong">
                        {order.tests?.length || 0} test
                        {order.tests?.length === 1 ? "" : "s"}
                      </span>
                      <span className="lab-table__muted">
                        {(order.tests || [])
                          .slice(0, 2)
                          .map((test) => test.testName)
                          .join(", ")}
                        {order.tests?.length > 2 ? " +" : ""}
                      </span>
                    </td>
                    <td>
                      <PriorityBadge priority={order.priority} />
                    </td>
                    <td>
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td>{formatDateTime(order.orderedAt)}</td>
                    <td>
                      <Link
                        className="staff-panel__link"
                        to={`/staff/lab/orders/${order.id}`}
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
            label="orders"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}
    </div>
  );
}

export default LabOrdersPage;
