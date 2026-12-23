import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FlaskConical, RefreshCw, Search } from "lucide-react";

import {
  createBillingInvoice,
  listLabCharges,
} from "../../../services/billingService";
import {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  Pagination,
} from "./BillingComponents";
import {
  doctorName,
  formatDateTime,
  formatMoney,
  getApiError,
  personName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const newIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `lab-charges-${crypto.randomUUID()}`;
  }
  return `lab-charges-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

function BillingLabChargesPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [selected, setSelected] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const idempotencyKey = useRef(newIdempotencyKey());

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    listLabCharges({ q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setOrders(result.orders || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load laboratory charges."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [query, page, retryKey]);

  const selectedTests = useMemo(
    () =>
      Object.entries(selected)
        .filter(([, value]) => value)
        .map(([key]) => {
          const [orderId, testId] = key.split(":");
          return { orderId, testId };
        }),
    [selected],
  );

  const selectedTotal = useMemo(() => {
    let total = 0;
    orders.forEach((order) => {
      order.tests.forEach((test) => {
        if (selected[`${order.orderId}:${test.testId}`] && test.price) {
          total += Number(test.price);
        }
      });
    });
    return total;
  }, [orders, selected]);

  const openConfirm = () => {
    idempotencyKey.current = newIdempotencyKey();
    setDialogError("");
    setConfirmOpen(true);
  };

  const createInvoice = async () => {
    const [firstKey] = Object.keys(selected).filter((key) => selected[key]);
    if (!firstKey) return;
    const [orderId] = firstKey.split(":");
    const order = orders.find((item) => item.orderId === orderId);
    if (!order?.patient?.id) {
      setDialogError("The selected laboratory order has no patient record.");
      return;
    }
    setBusy(true);
    setDialogError("");
    try {
      const result = await createBillingInvoice({
        patientId: order.patient.id,
        labTests: selectedTests,
        issue: true,
        idempotencyKey: idempotencyKey.current,
      });
      setConfirmOpen(false);
      setSelected({});
      navigate(`/staff/billing/invoices/${result.invoice.id}`);
    } catch (requestError) {
      setDialogError(
        getApiError(
          requestError,
          "We could not create the laboratory invoice.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Laboratory charges"
        title="Laboratory billing"
        subtitle="Bill doctor-ordered tests using configured laboratory prices."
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
        <button
          type="button"
          className="staff-button staff-button--primary"
          onClick={openConfirm}
          disabled={selectedTests.length === 0}
        >
          <FlaskConical size={14} aria-hidden="true" />
          Create lab invoice ({selectedTests.length})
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
              placeholder="Search order number, patient name, phone or email"
              aria-label="Search laboratory charges"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>
      </section>

      {loading ? (
        <BillingLoading label="Loading laboratory charges..." />
      ) : error ? (
        <BillingError
          title="We could not load laboratory charges"
          description={error}
          onRetry={() => {
            setLoading(true);
            setRetryKey((value) => value + 1);
          }}
        />
      ) : orders.length === 0 ? (
        <section className="staff-panel">
          <BillingEmpty
            title="No laboratory orders"
            description="Doctor-ordered tests will appear here once their prices are configured."
          />
        </section>
      ) : (
        <div className="billing-charge-list">
          {orders.map((order) => (
            <section className="staff-panel billing-lab-order" key={order.orderId}>
              <div className="billing-lab-order__header">
                <div>
                  <strong>
                    {order.orderNumber} - {personName(order.patient)}
                  </strong>
                  <span>
                    {doctorName(order.doctor)} - ordered{" "}
                    {formatDateTime(order.orderedAt)}
                  </span>
                </div>
                {order.pricingRequired && (
                  <span className="billing-charge-card__flag billing-charge-card__flag--warning">
                    Pricing configuration required
                  </span>
                )}
                {order.allTestsBilled && (
                  <span className="staff-badge staff-badge--completed">
                    Fully invoiced
                  </span>
                )}
              </div>
              <ul>
                {order.tests.map((test) => {
                  const key = `${order.orderId}:${test.testId}`;
                  const disabled = test.billed || !test.pricingConfigured;
                  return (
                    <li key={test.testId}>
                      <label
                        className={`billing-charge-card${
                          disabled ? " is-disabled" : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(selected[key])}
                          disabled={disabled}
                          onChange={(event) =>
                            setSelected((current) => ({
                              ...current,
                              [key]: event.target.checked,
                            }))
                          }
                        />
                        <span className="billing-charge-card__body">
                          <span className="billing-charge-card__title">
                            <FlaskConical size={15} aria-hidden="true" />
                            {test.testName}
                          </span>
                          <span className="billing-charge-card__meta">
                            {[test.testCode, test.sampleType]
                              .filter(Boolean)
                              .join(" - ")}
                          </span>
                          {test.billed ? (
                            <span className="billing-charge-card__flag">
                              Already invoiced
                            </span>
                          ) : !test.pricingConfigured ? (
                            <span className="billing-charge-card__flag billing-charge-card__flag--warning">
                              Pricing configuration required
                            </span>
                          ) : null}
                        </span>
                        <span className="billing-charge-card__amount">
                          {test.pricingConfigured
                            ? formatMoney(test.price, test.currency)
                            : "-"}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <Pagination
            pagination={pagination}
            label="laboratory orders"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </div>
      )}

      <BillingConfirmDialog
        open={confirmOpen}
        title="Create laboratory invoice?"
        description={`Create an issued invoice for ${selectedTests.length} selected test${
          selectedTests.length === 1 ? "" : "s"
        } with a configured total of ${formatMoney(selectedTotal)}.`}
        confirmLabel="Create and issue invoice"
        busy={busy}
        onCancel={() => {
          if (!busy) setConfirmOpen(false);
        }}
        onConfirm={createInvoice}
      >
        {dialogError && <BillingNotice tone="error">{dialogError}</BillingNotice>}
      </BillingConfirmDialog>
    </div>
  );
}

export default BillingLabChargesPage;
