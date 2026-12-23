import { RefreshCw } from "lucide-react";

import { FINANCE_RANGE_OPTIONS } from "./adminFinanceUtils";
import {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  InvoiceStatusBadge,
  PaymentMethodBadge,
  PaymentStatusBadge,
  Pagination,
  RefundStatusBadge,
} from "../staff/billing/BillingComponents";

export {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  InvoiceStatusBadge,
  PaymentMethodBadge,
  PaymentStatusBadge,
  Pagination,
  RefundStatusBadge,
};

export function AdminFinanceHeader({
  eyebrow,
  title,
  subtitle,
  onRefresh,
  loading = false,
  children,
}) {
  return (
    <BillingHeader eyebrow={eyebrow} title={title} subtitle={subtitle}>
      {children}
      {onRefresh && (
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      )}
    </BillingHeader>
  );
}

export function AdminRangeFilter({
  value = "30",
  from = "",
  to = "",
  onChange,
  disabled = false,
}) {
  const set = (patch) => onChange?.({ value, from, to, ...patch });

  return (
    <div className="admin-finance-range" role="group" aria-label="Date range">
      <label className="admin-range">
        <span>Range</span>
        <select
          value={value}
          onChange={(event) => set({ value: event.target.value })}
          disabled={disabled}
        >
          {FINANCE_RANGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {value === "custom" && (
        <div className="admin-finance-range__custom">
          <label className="admin-range">
            <span>From</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => set({ from: event.target.value })}
              disabled={disabled}
            />
          </label>
          <label className="admin-range">
            <span>To</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => set({ to: event.target.value })}
              disabled={disabled}
            />
          </label>
        </div>
      )}
    </div>
  );
}

export function AdminFinanceStat({ icon: Icon, tone = "green", label, value, hint }) {
  return (
    <article className="staff-stat">
      <span className={`staff-stat__icon staff-stat__icon--${tone}`}>
        {Icon && <Icon size={18} aria-hidden="true" />}
      </span>
      <p className="staff-stat__label">{label}</p>
      <p className="staff-stat__value">{value}</p>
      {hint && <p className="staff-stat__hint">{hint}</p>}
    </article>
  );
}

export function AdminFinanceEmptyRow({ colSpan, label }) {
  return (
    <tr>
      <td colSpan={colSpan}>
        <BillingEmpty title={label} description="Try changing the filters or date range." />
      </td>
    </tr>
  );
}

export function AdminFinancePermissionNotice({ title, description }) {
  return (
    <section className="staff-panel admin-permission">
      <strong>{title}</strong>
      <p>{description}</p>
    </section>
  );
}
