import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Banknote,
  CircleDollarSign,
  Clock,
  FileText,
  Receipt,
  RotateCcw,
  TrendingUp,
  Wallet,
} from "lucide-react";

import { getAdminBillingOverview } from "../../services/adminFinanceService";
import useAuth from "../../hooks/useAuth";
import {
  ADMIN_PERMISSIONS,
  hasAdminPermission,
} from "./adminUserUtils";
import {
  AdminFinanceHeader,
  AdminFinanceStat,
  AdminRangeFilter,
  BillingError,
  BillingLoading,
  BillingNotice,
} from "./AdminFinanceComponents";
import {
  financeRangeLabel,
  rangeQueryFromState,
} from "./adminFinanceUtils";
import { formatMoney } from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

const QUICK_LINKS = [
  {
    id: "invoices",
    to: "/admin/finance/invoices",
    label: "Invoices",
    description: "Search issued invoices, balances and line items.",
    permission: ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW,
    Icon: FileText,
  },
  {
    id: "payments",
    to: "/admin/finance/payments",
    label: "Payments",
    description: "Review transaction references and collected amounts.",
    permission: ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW,
    Icon: Receipt,
  },
  {
    id: "refunds",
    to: "/admin/finance/refunds",
    label: "Refunds",
    description: "Track approvals, processing and completed refunds.",
    permission: ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW,
    Icon: RotateCcw,
  },
  {
    id: "reports",
    to: "/admin/finance/reports",
    label: "Revenue reports",
    description: "Daily, weekly and monthly collection reporting.",
    permission: ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW,
    Icon: TrendingUp,
  },
];

function AdminBillingOverviewPage() {
  const { user } = useAuth();
  const canViewInvoices = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW,
  );
  const canViewReports = hasAdminPermission(
    user,
    ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW,
  );
  const [range, setRange] = useState({ value: "30", from: "", to: "" });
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
        const result = await getAdminBillingOverview(query);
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
    // The primitive range values are the intentional request dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey, range.value, range.from, range.to]);

  const retry = () => setRetryKey((value) => value + 1);
  const completedRefunds = data?.completedRefunds?.amount ?? 0;
  const pendingRefunds = data?.pendingRefunds ?? { amount: 0, count: 0 };
  const invoiceCounts = data?.invoiceCounts || {};
  const maxTrend = Math.max(
    1,
    ...(data?.trend || []).map((row) => Math.max(row.collected, row.refunded)),
  );

  return (
    <div className="staff-page admin-page admin-finance-page">
      <AdminFinanceHeader
        eyebrow="Financial management"
        title="Billing overview"
        subtitle={
          data
            ? `Read-only financial summary for ${financeRangeLabel(data.range)} in ${data.timezone}.`
            : "Loading invoiced, collected, outstanding and refund totals."
        }
        onRefresh={retry}
        loading={loading}
      >
        <AdminRangeFilter value={range.value} from={range.from} to={range.to} onChange={setRange} />
        {canViewReports && (
          <Link className="staff-button staff-button--primary" to="/admin/finance/reports">
            <TrendingUp size={14} aria-hidden="true" />
            Revenue reports
          </Link>
        )}
      </AdminFinanceHeader>

      {!query ? (
        <BillingNotice tone="info">
          Choose both a start and end date to load a custom financial period.
        </BillingNotice>
      ) : loading && !data ? (
        <BillingLoading label="Loading the billing overview..." />
      ) : error ? (
        <BillingError title="We could not load the billing overview" description={error} onRetry={retry} />
      ) : (
        <>
          <section className="staff-grid staff-grid--stats" aria-label="Financial totals">
            <AdminFinanceStat
              icon={CircleDollarSign}
              tone="blue"
              label="Total invoiced"
              value={formatMoney(data?.invoiced?.amount, data?.currency)}
              hint={`${data?.invoiced?.count ?? 0} invoices excluding drafts and cancellations`}
            />
            <AdminFinanceStat
              icon={Wallet}
              tone="green"
              label="Gross collected"
              value={formatMoney(data?.collected?.amount, data?.currency)}
              hint={`${data?.collected?.count ?? 0} successful payment records`}
            />
            <AdminFinanceStat
              icon={Banknote}
              tone="green"
              label="Net collected"
              value={formatMoney(data?.netCollected, data?.currency)}
              hint="Gross collections less completed refunds"
            />
            <AdminFinanceStat
              icon={Clock}
              tone="amber"
              label="Outstanding"
              value={formatMoney(data?.outstanding?.amount, data?.currency)}
              hint={`${data?.outstanding?.count ?? 0} unpaid, partially paid or overdue invoices`}
            />
            <AdminFinanceStat
              icon={RotateCcw}
              tone="rose"
              label="Completed refunds"
              value={formatMoney(completedRefunds, data?.currency)}
              hint={`${data?.completedRefunds?.count ?? 0} refunds completed in range`}
            />
            <AdminFinanceStat
              icon={RotateCcw}
              tone="amber"
              label="Pending refunds"
              value={formatMoney(pendingRefunds.amount, data?.currency)}
              hint={`${pendingRefunds.count ?? 0} requests awaiting approval or processing`}
            />
          </section>

          <section className="staff-grid staff-grid--halves" aria-label="Invoice and refund status">
            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Invoice position</h3>
                  <p className="staff-panel__subtitle">
                    Counts are derived from invoice status and recorded balances.
                  </p>
                </div>
              </div>
              <dl className="admin-finance-summary-grid">
                <div>
                  <dt>Partially paid</dt>
                  <dd>{invoiceCounts.partiallyPaid ?? 0}</dd>
                </div>
                <div>
                  <dt>Fully paid</dt>
                  <dd>{invoiceCounts.fullyPaid ?? 0}</dd>
                </div>
                <div>
                  <dt>Overdue</dt>
                  <dd>{invoiceCounts.overdue ?? 0}</dd>
                </div>
                <div>
                  <dt>Unpaid</dt>
                  <dd>{invoiceCounts.unpaid ?? 0}</dd>
                </div>
              </dl>
              {canViewInvoices && (
                <div className="admin-finance-inline-actions">
                  <Link className="staff-button staff-button--secondary" to="/admin/finance/invoices">
                    View invoices
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              )}
            </article>

            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Collections vs refunds</h3>
                  <p className="staff-panel__subtitle">
                    Daily successful collections and completed refunds in {financeRangeLabel(data?.range)}.
                  </p>
                </div>
              </div>
              {data?.trend?.length ? (
                <figure className="admin-trend">
                  <figcaption className="admin-visually-hidden">
                    Daily collected and completed refund amounts.
                  </figcaption>
                  <div className="admin-trend__plot" aria-hidden="true">
                    {data.trend.map((row) => (
                      <span className="admin-trend__column" key={row.date}>
                        <span
                          className="admin-trend__bar"
                          style={{
                            height: `${Math.max(2, Math.round((row.collected / maxTrend) * 100))}%`,
                          }}
                          title={`${row.date}: collected ${formatMoney(row.collected, data.currency)}`}
                        />
                      </span>
                    ))}
                  </div>
                  <details className="admin-trend__details">
                    <summary>Daily values</summary>
                    <ul className="admin-trend__values">
                      {data.trend.map((row) => (
                        <li key={row.date}>
                          <span>{row.date}</span>
                          <strong>
                            {formatMoney(row.collected, data.currency)} / -{formatMoney(row.refunded, data.currency)}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  </details>
                </figure>
              ) : (
                <p className="admin-finance-muted">No collection activity in this period.</p>
              )}
            </article>
          </section>

          {QUICK_LINKS.some((item) => hasAdminPermission(user, item.permission)) && (
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Financial workspaces</h3>
                  <p className="staff-panel__subtitle">
                    Open a read-only directory. Refund decisions remain gated by separate permissions.
                  </p>
                </div>
              </div>
              <div className="billing-quick-links">
                {QUICK_LINKS.filter((item) => hasAdminPermission(user, item.permission)).map(
                  ({ id, to, label, description, Icon }) => (
                    <Link key={id} to={to}>
                      <span>
                        <Icon size={16} aria-hidden="true" />
                      </span>
                      <strong>{label}</strong>
                      <small>{description}</small>
                    </Link>
                  ),
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default AdminBillingOverviewPage;
