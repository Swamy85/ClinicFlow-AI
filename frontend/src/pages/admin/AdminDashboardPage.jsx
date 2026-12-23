import { useEffect, useState } from "react";
import {
  Activity,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Inbox,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  UsersRound,
} from "lucide-react";

import {
  getAdminActivity,
  getAdminDashboard,
} from "../../services/adminService";
import {
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_CATEGORY_OPTIONS,
  APPOINTMENT_STATUS_LABELS,
  DESIGNATION_LABELS,
  PAYMENT_STATUS_LABELS,
  RANGE_OPTIONS,
  accountStatusTone,
  appointmentStatusTone,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatRange,
  getApiError,
  labelFor,
  paymentStatusTone,
} from "./adminUtils";
import "../staff/StaffPages.css";
import "./AdminDashboardPage.css";

const ACTIVITY_PAGE_SIZE = 10;

function StatCard({ icon: Icon, tone = "green", label, value, hint }) {
  return (
    <article className="staff-stat">
      <span className={`staff-stat__icon staff-stat__icon--${tone}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <p className="staff-stat__label">{label}</p>
      <p className="staff-stat__value">{value}</p>
      {hint && <p className="staff-stat__hint">{hint}</p>}
    </article>
  );
}

function TrendChart({
  series = [],
  valueKey = "count",
  label,
  formatValue = formatNumber,
  tone = "green",
}) {
  if (!series.length) {
    return <p className="admin-muted">No trend data available yet.</p>;
  }

  const values = series.map((item) => Number(item[valueKey]) || 0);
  const max = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);

  return (
    <figure className="admin-trend">
      <figcaption className="admin-visually-hidden">
        {label}: {formatValue(total)} total across {series.length} day
        {series.length === 1 ? "" : "s"}.
      </figcaption>
      <div
        className={`admin-trend__plot admin-trend__plot--${tone}`}
        aria-hidden="true"
      >
        {series.map((item) => {
          const value = Number(item[valueKey]) || 0;

          return (
            <span
              key={item.date}
              className="admin-trend__column"
              title={`${formatDate(item.date)}: ${formatValue(value)}`}
            >
              <span
                className="admin-trend__bar"
                style={{
                  height: `${Math.max(2, Math.round((value / max) * 100))}%`,
                }}
              />
            </span>
          );
        })}
      </div>
      <details className="admin-trend__details">
        <summary>View daily values</summary>
        <ul className="admin-trend__values">
          {series.map((item) => (
            <li key={item.date}>
              <span>{formatDate(item.date)}</span>
              <strong>{formatValue(Number(item[valueKey]) || 0)}</strong>
            </li>
          ))}
        </ul>
      </details>
    </figure>
  );
}

function DistributionList({ items = [], total = 0 }) {
  if (!items.length) {
    return <p className="admin-muted">No distribution data available.</p>;
  }

  const fallbackTotal = items.reduce(
    (sum, item) => sum + (Number(item.value) || 0),
    0,
  );
  const safeTotal = Math.max(1, total || fallbackTotal);

  return (
    <ul className="admin-distribution">
      {items.map((item) => {
        const value = Number(item.value) || 0;
        const percent = Math.round((value / safeTotal) * 100);

        return (
          <li key={item.key} className="admin-distribution__row">
            <span className="admin-distribution__label">{item.label}</span>
            <span className="admin-distribution__value">
              {formatNumber(value)} <small>{percent}%</small>
            </span>
            <span className="admin-distribution__track" aria-hidden="true">
              <span
                className="admin-distribution__fill"
                style={{ width: value === 0 ? "0%" : `${Math.max(4, percent)}%` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function StatusBreakdown({ items = [], total = 0 }) {
  const fallbackTotal = items.reduce(
    (sum, item) => sum + (Number(item.value) || 0),
    0,
  );
  const safeTotal = Math.max(1, total || fallbackTotal);

  return (
    <ul className="admin-status-list">
      {items.map((item) => {
        const value = Number(item.value) || 0;
        const percent = Math.round((value / safeTotal) * 100);

        return (
          <li key={item.key} className="admin-status-list__item">
            <span className={`staff-badge staff-badge--${item.tone || "neutral"}`}>
              {item.label}
            </span>
            <span className="admin-status-list__value">
              {formatNumber(value)}
            </span>
            <span className="admin-status-list__track" aria-hidden="true">
              <span
                className="admin-status-list__fill"
                style={{ width: value === 0 ? "0%" : `${Math.max(4, percent)}%` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function PermissionNotice({ title, description }) {
  return (
    <div className="admin-permission">
      <ShieldCheck size={20} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
    </div>
  );
}

function AdminDashboardPage() {
  const [days, setDays] = useState(RANGE_OPTIONS[0].value);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const [activityData, setActivityData] = useState(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [activityPage, setActivityPage] = useState(1);
  const [activityCategory, setActivityCategory] = useState("");
  const [activityRetryKey, setActivityRetryKey] = useState(0);

  const access = data?.access || {};
  const canViewActivity = Boolean(access.activity);

  useEffect(() => {
    let isCurrentRequest = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getAdminDashboard({ days })
      .then((result) => {
        if (isCurrentRequest) setData(result);
      })
      .catch((requestError) => {
        if (isCurrentRequest) {
          setError(
            getApiError(
              requestError,
              "We could not load the administration dashboard.",
            ),
          );
        }
      })
      .finally(() => {
        if (isCurrentRequest) setLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [days, retryKey]);

  useEffect(() => {
    if (!canViewActivity) return undefined;

    let isCurrentRequest = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActivityLoading(true);
    setActivityError("");

    getAdminActivity({
      days,
      page: activityPage,
      limit: ACTIVITY_PAGE_SIZE,
      category: activityCategory,
    })
      .then((result) => {
        if (isCurrentRequest) setActivityData(result);
      })
      .catch((requestError) => {
        if (isCurrentRequest) {
          setActivityError(
            getApiError(
              requestError,
              "We could not load operational activity.",
            ),
          );
        }
      })
      .finally(() => {
        if (isCurrentRequest) setActivityLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [
    canViewActivity,
    activityPage,
    activityCategory,
    days,
    activityRetryKey,
  ]);

  const refreshDashboard = () => {
    setRetryKey((value) => value + 1);
    setActivityPage(1);
    setActivityRetryKey((value) => value + 1);
  };

  const handleRangeChange = (event) => {
    setDays(Number(event.target.value));
    setActivityPage(1);
    setActivityCategory("");
  };

  const handleCategoryChange = (event) => {
    setActivityCategory(event.target.value);
    setActivityPage(1);
  };

  const statistics = data?.statistics || {};
  const patients = data?.patients || {};
  const doctors = data?.doctors || {};
  const staff = data?.staff || {};
  const appointments = data?.appointments || {};
  const revenue = data?.revenue || null;

  const patientStatusItems = [
    {
      key: "active",
      label: "Active",
      value: patients.active,
      tone: accountStatusTone("active"),
    },
    {
      key: "inactive",
      label: "Inactive",
      value: patients.inactive,
      tone: accountStatusTone("inactive"),
    },
    {
      key: "suspended",
      label: "Suspended",
      value: patients.suspended,
      tone: accountStatusTone("suspended"),
    },
    {
      key: "pending",
      label: "Pending verification",
      value: patients.pendingVerification,
      tone: accountStatusTone("pending_verification"),
    },
  ];

  const specialtyItems = (doctors.bySpecialty || []).map((item) => ({
    key: item.specialty,
    label: item.specialty,
    value: item.count,
  }));

  const designationItems = (staff.byDesignation || []).map((item) => ({
    key: item.designation,
    label:
      item.label || labelFor(DESIGNATION_LABELS, item.designation, "Unassigned"),
    value: item.count,
  }));

  const departmentItems = (staff.byDepartment || []).map((item) => ({
    key: item.department,
    label: item.label || item.department,
    value: item.count,
  }));

  const appointmentStatusItems = (appointments.statusDistribution || []).map(
    (item) => ({
      key: item.status,
      label: labelFor(APPOINTMENT_STATUS_LABELS, item.status),
      value: item.count,
      tone: appointmentStatusTone(item.status),
    }),
  );

  const paymentStatusItems = (revenue?.paymentStatusDistribution || []).map(
    (item) => ({
      key: item.status,
      label: labelFor(PAYMENT_STATUS_LABELS, item.status),
      value: item.count,
      tone: paymentStatusTone(item.status),
    }),
  );

  const paymentTotal = paymentStatusItems.reduce(
    (sum, item) => sum + (Number(item.value) || 0),
    0,
  );

  const workload = staff.workload || {};

  return (
    <div className="staff-page admin-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">Administration</p>
          <h2 className="staff-page__title">Clinic-wide performance overview</h2>
          <p className="staff-page__subtitle">
            {data
              ? `Reporting for ${formatRange(data.range)} in ${data.timezone}.`
              : "Loading clinic-wide patient, staff and appointment metrics."}
          </p>
        </div>
        <div className="admin-toolbar">
          <label className="admin-range">
            <span>Range</span>
            <select
              value={days}
              onChange={handleRangeChange}
              aria-label="Reporting range"
            >
              {RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={refreshDashboard}
            disabled={loading}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {loading && !data ? (
        <section className="staff-panel staff-state" role="status">
          <span className="staff-spinner" aria-hidden="true" />
          <p>Loading administration overview…</p>
        </section>
      ) : error ? (
        <section
          className="staff-panel staff-state staff-state--error"
          role="alert"
        >
          <strong>We couldn’t load the administration dashboard</strong>
          <p>{error}</p>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={refreshDashboard}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Try again
          </button>
        </section>
      ) : (
        <>
          <section className="staff-grid staff-grid--stats" aria-label="Totals">
            <StatCard
              icon={UsersRound}
              tone="green"
              label="Total patients"
              value={formatNumber(statistics.totalPatients)}
              hint={`${formatNumber(patients.newInRange || 0)} registered in range`}
            />
            <StatCard
              icon={Stethoscope}
              tone="blue"
              label="Total doctors"
              value={formatNumber(statistics.totalDoctors)}
              hint={`${formatNumber(doctors.active || 0)} active doctors`}
            />
            <StatCard
              icon={ClipboardList}
              tone="amber"
              label="Staff members"
              value={formatNumber(statistics.totalStaff)}
              hint={`${formatNumber(workload.openTasks || 0)} open tasks`}
            />
            <StatCard
              icon={CalendarCheck}
              tone="rose"
              label="Appointments"
              value={formatNumber(statistics.totalAppointments)}
              hint={`${formatNumber(appointments.today || 0)} scheduled today`}
            />
          </section>

          <section
            className="staff-grid staff-grid--halves"
            aria-label="Patient and doctor statistics"
          >
            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Patients <small>{formatNumber(patients.total || 0)} total</small>
                  </h3>
                  <p className="staff-panel__subtitle">
                    Account status distribution and new registrations during the
                    selected range.
                  </p>
                </div>
              </div>
              <StatusBreakdown
                items={patientStatusItems}
                total={patients.total || 0}
              />
              <h4 className="admin-subheading">New registrations</h4>
              <TrendChart
                series={patients.trend || []}
                label="New patient registrations"
              />
            </article>

            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Doctors <small>{formatNumber(doctors.total || 0)} total</small>
                  </h3>
                  <p className="staff-panel__subtitle">
                    {formatNumber(doctors.newInRange || 0)} joined during the
                    selected range.
                  </p>
                </div>
              </div>
              <h4 className="admin-subheading">By primary specialty</h4>
              <DistributionList
                items={specialtyItems}
                total={doctors.total || 0}
              />
              <h4 className="admin-subheading">Doctors added</h4>
              <TrendChart
                series={doctors.trend || []}
                label="Doctors added"
                tone="blue"
              />
            </article>
          </section>

          <section
            className="staff-grid staff-grid--halves"
            aria-label="Staff and appointment statistics"
          >
            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Staff <small>{formatNumber(staff.total || 0)} total</small>
                  </h3>
                  <p className="staff-panel__subtitle">
                    {formatNumber(staff.active || 0)} active ·{" "}
                    {formatNumber(workload.openTasks || 0)} open tasks ·{" "}
                    {formatNumber(workload.overdueTasks || 0)} overdue
                  </p>
                </div>
              </div>
              <h4 className="admin-subheading">By designation</h4>
              <DistributionList
                items={designationItems}
                total={staff.total || 0}
              />
              <h4 className="admin-subheading">By department</h4>
              <DistributionList
                items={departmentItems}
                total={staff.total || 0}
              />
              <h4 className="admin-subheading">Task workload</h4>
              <dl className="admin-metrics">
                <div>
                  <dt>Pending</dt>
                  <dd>{formatNumber(workload.pendingTasks)}</dd>
                </div>
                <div>
                  <dt>In progress</dt>
                  <dd>{formatNumber(workload.inProgressTasks)}</dd>
                </div>
                <div>
                  <dt>Overdue</dt>
                  <dd>{formatNumber(workload.overdueTasks)}</dd>
                </div>
                <div>
                  <dt>Completed in range</dt>
                  <dd>{formatNumber(workload.completedInRange)}</dd>
                </div>
              </dl>
            </article>

            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Appointments{" "}
                    <small>{formatNumber(appointments.total || 0)} all time</small>
                  </h3>
                  <p className="staff-panel__subtitle">
                    {formatNumber(appointments.today || 0)} today ·{" "}
                    {formatNumber(appointments.upcoming || 0)} upcoming ·{" "}
                    {formatNumber(appointments.rangeTotal || 0)} in range
                  </p>
                </div>
              </div>
              <StatusBreakdown
                items={appointmentStatusItems}
                total={appointments.rangeTotal || 0}
              />
              <h4 className="admin-subheading">Scheduled trend</h4>
              <TrendChart
                series={appointments.trend || []}
                label="Appointments scheduled"
                tone="amber"
              />
            </article>
          </section>

          <section aria-label="Revenue overview">
            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Revenue overview{" "}
                    <small>{revenue?.currency || "INR"}</small>
                  </h3>
                  <p className="staff-panel__subtitle">
                    Invoiced and collected amounts are tracked separately.
                    Completed refunds reduce net collected revenue.
                  </p>
                </div>
              </div>

              {!access.finance ? (
                <PermissionNotice
                  title="Financial data is restricted"
                  description="Your administrator account does not include the finance permission required to view revenue figures."
                />
              ) : !revenue ? (
                <div className="staff-empty">
                  <span className="staff-empty__icon">
                    <ShieldCheck size={18} aria-hidden="true" />
                  </span>
                  <strong>No revenue data available</strong>
                  <p>Revenue totals appear here once invoices and payments are recorded.</p>
                </div>
              ) : (
                <>
                  <dl className="admin-money-grid">
                    <div>
                      <dt>Invoiced</dt>
                      <dd>{formatMoney(revenue.invoiced, revenue.currency)}</dd>
                      <small>
                        {formatNumber(revenue.invoicesIssued)} invoices issued
                      </small>
                    </div>
                    <div>
                      <dt>Collected</dt>
                      <dd>{formatMoney(revenue.collected, revenue.currency)}</dd>
                      <small>
                        {formatNumber(revenue.paymentsRecorded)} payments recorded
                      </small>
                    </div>
                    <div>
                      <dt>Refunded</dt>
                      <dd>{formatMoney(revenue.refunded, revenue.currency)}</dd>
                      <small>
                        {formatNumber(revenue.refundsCompleted)} completed refunds
                      </small>
                    </div>
                    <div className="admin-money-grid__accent">
                      <dt>Net collected</dt>
                      <dd>{formatMoney(revenue.netCollected, revenue.currency)}</dd>
                      <small>Collected minus completed refunds</small>
                    </div>
                    <div>
                      <dt>Outstanding</dt>
                      <dd>{formatMoney(revenue.outstanding, revenue.currency)}</dd>
                      <small>Unpaid invoice balances</small>
                    </div>
                  </dl>

                  <div className="admin-split">
                    <div>
                      <h4 className="admin-subheading">Net collected trend</h4>
                      <TrendChart
                        series={revenue.trend || []}
                        valueKey="net"
                        label="Net collected revenue"
                        formatValue={(value) =>
                          formatMoney(value, revenue.currency)
                        }
                      />
                    </div>
                    <div>
                      <h4 className="admin-subheading">Payment statuses</h4>
                      <StatusBreakdown
                        items={paymentStatusItems}
                        total={paymentTotal}
                      />
                      {revenue.pendingRefunds?.count > 0 && (
                        <p className="admin-note">
                          {formatNumber(revenue.pendingRefunds.count)} pending
                          refund
                          {revenue.pendingRefunds.count === 1 ? "" : "s"} worth{" "}
                          {formatMoney(
                            revenue.pendingRefunds.amount,
                            revenue.currency,
                          )}{" "}
                          await processing.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </article>
          </section>

          <section aria-label="Operational activity">
            <article className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Operational activity</h3>
                  <p className="staff-panel__subtitle">
                    Non-clinical staff audit events. Clinical notes, diagnoses
                    and patient contact details are never shown.
                  </p>
                </div>
                {access.activity && (
                  <label className="admin-activity-filter">
                    <span>Category</span>
                    <select
                      value={activityCategory}
                      onChange={handleCategoryChange}
                      aria-label="Filter activity by category"
                    >
                      <option value="">All categories</option>
                      {ACTIVITY_CATEGORY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {!access.activity ? (
                <PermissionNotice
                  title="Audit activity is restricted"
                  description="Your administrator account does not include the activity permission required to view operational audit records."
                />
              ) : activityLoading ? (
                <div className="staff-state" role="status">
                  <span className="staff-spinner" aria-hidden="true" />
                  <p>Loading operational activity…</p>
                </div>
              ) : activityError ? (
                <div className="staff-state staff-state--error" role="alert">
                  <strong>We couldn’t load operational activity</strong>
                  <p>{activityError}</p>
                  <button
                    type="button"
                    className="staff-button staff-button--secondary"
                    onClick={() => setActivityRetryKey((value) => value + 1)}
                  >
                    <RefreshCw size={15} aria-hidden="true" />
                    Try again
                  </button>
                </div>
              ) : !activityData?.activities?.length ? (
                <div className="staff-empty">
                  <span className="staff-empty__icon">
                    <Inbox size={18} aria-hidden="true" />
                  </span>
                  <strong>No activity found</strong>
                  <p>No operational events match the selected filters.</p>
                </div>
              ) : (
                <>
                  <ul className="staff-list">
                    {activityData.activities.map((item) => (
                      <li key={item.id} className="staff-list__item">
                        <span className="staff-list__icon">
                          <Activity size={16} aria-hidden="true" />
                        </span>
                        <div className="staff-list__main">
                          <p className="staff-list__title">
                            {item.description || item.action}
                          </p>
                          <p className="staff-list__meta">
                            <span>
                              {labelFor(
                                ACTIVITY_CATEGORY_LABELS,
                                item.category,
                              )}
                            </span>
                            {item.actor?.fullName && (
                              <span>{item.actor.fullName}</span>
                            )}
                            {(item.actor?.designation || item.actor?.role) && (
                              <span>
                                {item.actor.designation
                                  ? labelFor(
                                      DESIGNATION_LABELS,
                                      item.actor.designation,
                                    )
                                  : item.actor.role}
                              </span>
                            )}
                            <span>{formatDateTime(item.createdAt)}</span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="admin-pagination">
                    <p>
                      Page {activityData.pagination.page} of{" "}
                      {Math.max(1, activityData.pagination.pages)} ·{" "}
                      {formatNumber(activityData.pagination.total)} events
                    </p>
                    <div className="admin-pagination__controls">
                      <button
                        type="button"
                        className="staff-button staff-button--ghost staff-button--small"
                        onClick={() =>
                          setActivityPage((value) => Math.max(1, value - 1))
                        }
                        disabled={activityData.pagination.page <= 1}
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                        Previous
                      </button>
                      <button
                        type="button"
                        className="staff-button staff-button--ghost staff-button--small"
                        onClick={() =>
                          setActivityPage((value) => value + 1)
                        }
                        disabled={
                          activityData.pagination.page >=
                          Math.max(1, activityData.pagination.pages)
                        }
                      >
                        Next
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </article>
          </section>
        </>
      )}
    </div>
  );
}

export default AdminDashboardPage;
