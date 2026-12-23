import { useEffect, useState } from "react";
import {
  Banknote,
  CircleDollarSign,
  Clock,
  RotateCcw,
  Wallet,
} from "lucide-react";

import { getAdminRevenueReport } from "../../services/adminFinanceService";
import {
  AdminFinanceHeader,
  AdminFinanceStat,
  AdminRangeFilter,
  BillingError,
  BillingLoading,
  BillingNotice,
} from "./AdminFinanceComponents";
import {
  INVOICE_SOURCE_LABELS,
  financeRangeLabel,
  rangeQueryFromState,
} from "./adminFinanceUtils";
import {
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  REFUND_STATUS_LABELS,
  formatMoney,
  labelFor,
} from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

const PERIOD_OPTIONS = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

const periodKey = (period) =>
  period === "weekly" ? "weekStart" : period === "monthly" ? "month" : "date";

function AdminRevenueReportsPage() {
  const [range, setRange] = useState({ value: "30", from: "", to: "" });
  const [period, setPeriod] = useState("daily");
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
        const result = await getAdminRevenueReport(query);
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
  }, [retryKey, range.value, range.from, range.to]);

  const periods = data?.periods?.[period] || [];
  const key = periodKey(period);
  const breakdowns = data?.breakdowns || {};

  return (
    <div className="staff-page admin-page admin-finance-page">
      <AdminFinanceHeader
        eyebrow="Financial management"
        title="Revenue reports"
        subtitle={
          data
            ? `Collections and completed refunds for ${financeRangeLabel(data.range)} in ${data.timezone}. Invoiced and outstanding amounts are reported separately from collected revenue.`
            : "Loading revenue reporting."
        }
        onRefresh={() => setRetryKey((value) => value + 1)}
        loading={loading}
      >
        <AdminRangeFilter value={range.value} from={range.from} to={range.to} onChange={setRange} />
      </AdminFinanceHeader>

      {!query ? (
        <BillingNotice tone="info">Choose both a start and end date to load a custom reporting period.</BillingNotice>
      ) : loading && !data ? (
        <BillingLoading label="Loading revenue reports..." />
      ) : error ? (
        <BillingError title="We could not load revenue reports" description={error} onRetry={() => setRetryKey((value) => value + 1)} />
      ) : (
        <>
          <section className="staff-grid staff-grid--stats" aria-label="Revenue totals">
            <AdminFinanceStat
              icon={Wallet}
              tone="green"
              label="Gross collections"
              value={formatMoney(data?.grossCollections, data?.currency)}
              hint={`${data?.collections?.count ?? 0} successful payment records`}
            />
            <AdminFinanceStat
              icon={RotateCcw}
              tone="rose"
              label="Completed refunds"
              value={formatMoney(data?.completedRefunds, data?.currency)}
              hint={`${data?.refunds?.count ?? 0} refunds completed in range`}
            />
            <AdminFinanceStat
              icon={Banknote}
              tone="green"
              label="Net collections"
              value={formatMoney(data?.netCollections, data?.currency)}
              hint="Gross collections less completed refunds"
            />
            <AdminFinanceStat
              icon={CircleDollarSign}
              tone="blue"
              label="Invoiced"
              value={formatMoney(data?.invoiced, data?.currency)}
              hint="Issued invoices excluding drafts and cancellations"
            />
            <AdminFinanceStat
              icon={Clock}
              tone="amber"
              label="Outstanding"
              value={formatMoney(data?.outstanding, data?.currency)}
              hint="Reported separately; not collected revenue"
            />
          </section>

          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">Collections by period</h3>
                <p className="staff-panel__subtitle">
                  Successful payment collections less refunds completed in the same period.
                </p>
              </div>
              <div className="admin-finance-inline-actions" role="group" aria-label="Reporting period">
                {PERIOD_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`staff-button ${period === option.value ? "staff-button--primary" : "staff-button--secondary"} staff-button--small`}
                    onClick={() => setPeriod(option.value)}
                    aria-pressed={period === option.value}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {periods.length === 0 ? (
              <p className="admin-finance-muted">No collection or refund activity in this period.</p>
            ) : (
              <div className="billing-table-wrap admin-finance-period-table">
                <table className="billing-table">
                  <thead>
                    <tr>
                      <th scope="col">{PERIOD_OPTIONS.find((item) => item.value === period)?.label} period</th>
                      <th scope="col">Collected</th>
                      <th scope="col">Completed refunds</th>
                      <th scope="col">Net</th>
                      <th scope="col">Days</th>
                    </tr>
                  </thead>
                  <tbody>
                    {periods.map((row) => (
                      <tr key={row[key]}>
                        <td><span className="billing-table__strong">{row[key]}</span></td>
                        <td>{formatMoney(row.collected, data.currency)}</td>
                        <td>{formatMoney(row.refunded, data.currency)}</td>
                        <td>{formatMoney(row.net, data.currency)}</td>
                        <td>{row.days}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">Reconciliation</h3>
                <p className="staff-panel__subtitle">
                  These figures are produced from the same source records and range boundaries as the billing overview.
                </p>
              </div>
            </div>
            <dl className="admin-finance-summary-grid">
              <div>
                <dt>Invoiced (invoice.issuedAt)</dt>
                <dd>{formatMoney(data?.reconciliation?.invoiced, data?.currency)}</dd>
              </div>
              <div>
                <dt>Collected (payment.transactionAt)</dt>
                <dd>{formatMoney(data?.reconciliation?.collected, data?.currency)}</dd>
              </div>
              <div>
                <dt>Completed refunds (refund.completedAt)</dt>
                <dd>{formatMoney(data?.reconciliation?.completedRefunds, data?.currency)}</dd>
              </div>
              <div>
                <dt>Net collected</dt>
                <dd>{formatMoney(data?.reconciliation?.netCollected, data?.currency)}</dd>
              </div>
              <div>
                <dt>Outstanding invoices</dt>
                <dd>{formatMoney(data?.reconciliation?.outstanding, data?.currency)}</dd>
              </div>
            </dl>
          </section>

          <div className="admin-finance-breakdowns">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Collections by payment method</h3>
                  <p className="staff-panel__subtitle">Successful payment records only.</p>
                </div>
              </div>
              {(breakdowns.paymentMethods || []).length === 0 ? (
                <p className="admin-finance-muted">No successful collections in this period.</p>
              ) : (
                <ul className="billing-mini-list">
                  {breakdowns.paymentMethods.map((row) => (
                    <li key={row.method}>
                      <div className="billing-mini-list__main">
                        <strong>{labelFor(PAYMENT_METHOD_LABELS, row.method, "Not recorded")}</strong>
                        <span>{row.count} payments</span>
                      </div>
                      <div className="billing-mini-list__meta">
                        <strong>{formatMoney(row.amount, data?.currency)}</strong>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Invoiced charges by source</h3>
                  <p className="staff-panel__subtitle">
                    Invoice line totals, not collections. Categories come from existing source fields.
                  </p>
                </div>
              </div>
              {(breakdowns.invoiceSources || []).length === 0 ? (
                <p className="admin-finance-muted">No invoice line items in this period.</p>
              ) : (
                <ul className="billing-mini-list">
                  {breakdowns.invoiceSources.map((row) => (
                    <li key={row.sourceType}>
                      <div className="billing-mini-list__main">
                        <strong>{INVOICE_SOURCE_LABELS[row.sourceType] || "Charge"}</strong>
                        <span>{row.count} line items</span>
                      </div>
                      <div className="billing-mini-list__meta">
                        <strong>{formatMoney(row.amount, data?.currency)}</strong>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Invoice status counts</h3>
                  <p className="staff-panel__subtitle">Invoices issued within the selected range.</p>
                </div>
              </div>
              <ul className="billing-mini-list">
                {(breakdowns.invoiceStatuses || [])
                  .filter((row) => row.count > 0)
                  .map((row) => (
                    <li key={row.status}>
                      <div className="billing-mini-list__main">
                        <strong>{labelFor(INVOICE_STATUS_LABELS, row.status)}</strong>
                      </div>
                      <div className="billing-mini-list__meta">
                        <strong>{row.count}</strong>
                      </div>
                    </li>
                  ))}
              </ul>
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Payment and refund states</h3>
                  <p className="staff-panel__subtitle">Transaction counts in the selected range.</p>
                </div>
              </div>
              <h4 className="admin-subheading">Payments</h4>
              <ul className="billing-mini-list">
                {(breakdowns.paymentStatuses || [])
                  .filter((row) => row.count > 0)
                  .map((row) => (
                    <li key={row.status}>
                      <div className="billing-mini-list__main">
                        <strong>{labelFor(PAYMENT_STATUS_LABELS, row.status)}</strong>
                      </div>
                      <div className="billing-mini-list__meta">
                        <strong>{row.count}</strong>
                      </div>
                    </li>
                  ))}
              </ul>
              <h4 className="admin-subheading">Refund requests</h4>
              <ul className="billing-mini-list">
                {(breakdowns.refundStatuses || [])
                  .filter((row) => row.count > 0)
                  .map((row) => (
                    <li key={row.status}>
                      <div className="billing-mini-list__main">
                        <strong>{labelFor(REFUND_STATUS_LABELS, row.status)}</strong>
                      </div>
                      <div className="billing-mini-list__meta">
                        <strong>{row.count}</strong>
                      </div>
                    </li>
                  ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default AdminRevenueReportsPage;
