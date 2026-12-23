import Invoice from "../models/Invoice.js";
import Payment, { PAYMENT_STATUSES } from "../models/Payment.js";
import Refund from "../models/Refund.js";

import {
  BILLING_CURRENCY,
  BILLING_REFUND_RESERVING_STATUSES,
  BILLING_REFUND_STATUS,
} from "../constants/billing.js";
import { ADMIN_TIMEZONE } from "../constants/admin.js";
import {
  rangeResponse,
  resolveRange,
} from "./adminDashboard.service.js";
import {
  approveBillingRefund,
  completeBillingRefund,
  failBillingRefund,
  getBillingInvoiceDetails,
  getBillingInvoiceDocument,
  getBillingPaymentDetails,
  getBillingPaymentReceipt,
  getBillingRefundDetails,
  listBillingInvoices,
  listBillingPayments,
  listBillingRefunds,
  processBillingRefund,
  rejectBillingRefund,
} from "./billing.service.js";
import { moneyAtLeastZero, roundMoney } from "../utils/money.js";
import { addCalendarDays } from "../utils/scheduleTime.js";

// These status sets mirror the authoritative billing definitions: only
// successful payments count as collected, draft/cancelled invoices are not
// invoiced revenue, and only completed refunds reduce collections.
const COLLECTED_PAYMENT_STATUSES = Object.freeze([
  "successful",
  "partially_refunded",
  "refunded",
]);
const INVOICED_EXCLUDED_STATUSES = Object.freeze(["draft", "cancelled"]);
const OUTSTANDING_INVOICE_STATUSES = Object.freeze([
  "unpaid",
  "partially_paid",
  "overdue",
]);

const toMoney = (value) => roundMoney(Number(value) || 0);
const facetOf = (rows) => (Array.isArray(rows) ? rows[0] || {} : {});
const countOf = (rows) => Number(rows?.[0]?.count) || 0;
const amountOf = (rows) => toMoney(rows?.[0]?.amount || 0);
const statusMapFrom = (rows = []) =>
  new Map(rows.map((row) => [row._id, Number(row.count) || 0]));
const amountMapFrom = (rows = []) =>
  new Map(
    rows.map((row) => [row._id, { amount: toMoney(row.amount), count: Number(row.count) || 0 }]),
  );
const dayMapFrom = (rows = []) =>
  new Map(rows.map((row) => [row._id, toMoney(row.amount)]));

const statusDistribution = (statuses, statusMap) =>
  statuses.map((status) => ({
    status,
    count: statusMap.get(status) || 0,
  }));

const buildDailyTrend = (range, paymentDays, refundDays) => {
  const trend = [];

  for (
    let date = range.fromDate;
    date <= range.toDate;
    date = addCalendarDays(date, 1)
  ) {
    const collected = paymentDays.get(date) || 0;
    const refunded = refundDays.get(date) || 0;
    trend.push({
      date,
      collected,
      refunded,
      net: moneyAtLeastZero(collected - refunded),
    });
  }

  return trend;
};

const startOfIsoWeek = (dateString) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  const day = date.getUTCDay();
  const difference = (day + 6) % 7;
  date.setUTCDate(date.getUTCDate() - difference);
  return date.toISOString().slice(0, 10);
};

const aggregatePeriods = (trend, keyFor, fieldName) => {
  const periods = new Map();

  for (const row of trend) {
    const key = keyFor(row.date);
    const current = periods.get(key) || {
      collected: 0,
      refunded: 0,
      net: 0,
      days: 0,
    };
    current.collected = toMoney(current.collected + row.collected);
    current.refunded = toMoney(current.refunded + row.refunded);
    current.net = moneyAtLeastZero(current.collected - current.refunded);
    current.days += 1;
    periods.set(key, current);
  }

  return [...periods.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => ({ [fieldName]: key, ...value }));
};

export const buildAdminFinancialMetrics = async (range) => {
  const [invoiceRows, paymentRows, refundRows] = await Promise.all([
    Invoice.aggregate([
      {
        $match: {
          issuedAt: { $gte: range.from, $lt: range.to },
          currency: BILLING_CURRENCY,
          status: { $nin: INVOICED_EXCLUDED_STATUSES },
        },
      },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                amount: { $sum: "$total" },
                count: { $sum: 1 },
              },
            },
          ],
          byStatus: [
            {
              $group: {
                _id: "$status",
                amount: { $sum: "$total" },
                count: { $sum: 1 },
              },
            },
          ],
          outstanding: [
            { $match: { status: { $in: OUTSTANDING_INVOICE_STATUSES } } },
            {
              $group: {
                _id: null,
                amount: {
                  $sum: {
                    $ifNull: [
                      "$balance",
                      { $subtract: ["$total", { $ifNull: ["$amountPaid", 0] }] },
                    ],
                  },
                },
                count: { $sum: 1 },
              },
            },
          ],
          partiallyPaid: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $gt: [{ $ifNull: ["$amountPaid", 0] }, 0] },
                    { $gt: [{ $ifNull: ["$balance", 0] }, 0] },
                  ],
                },
              },
            },
            { $count: "count" },
          ],
          fullyPaid: [{ $match: { status: "paid" } }, { $count: "count" }],
          overdue: [{ $match: { status: "overdue" } }, { $count: "count" }],
          bySource: [
            { $unwind: "$items" },
            {
              $group: {
                _id: { $ifNull: ["$items.sourceType", "manual"] },
                amount: { $sum: "$items.lineTotal" },
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]).exec(),
    Payment.aggregate([
      {
        $match: {
          transactionAt: { $gte: range.from, $lt: range.to },
          currency: BILLING_CURRENCY,
        },
      },
      {
        $facet: {
          collected: [
            { $match: { status: { $in: COLLECTED_PAYMENT_STATUSES } } },
            {
              $group: {
                _id: null,
                amount: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
          ],
          byStatus: [
            {
              $group: {
                _id: "$status",
                amount: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
          ],
          byMethod: [
            { $match: { status: { $in: COLLECTED_PAYMENT_STATUSES } } },
            {
              $group: {
                _id: { $ifNull: ["$paymentMethod", "not_recorded"] },
                amount: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
          ],
          byDay: [
            { $match: { status: { $in: COLLECTED_PAYMENT_STATUSES } } },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: "%Y-%m-%d",
                    date: "$transactionAt",
                    timezone: ADMIN_TIMEZONE,
                  },
                },
                amount: { $sum: "$amount" },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]).exec(),
    Refund.aggregate([
      { $match: { currency: BILLING_CURRENCY } },
      {
        $facet: {
          completed: [
            {
              $match: {
                status: BILLING_REFUND_STATUS.COMPLETED,
                completedAt: { $gte: range.from, $lt: range.to },
              },
            },
            {
              $group: {
                _id: null,
                amount: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
          ],
          completedByDay: [
            {
              $match: {
                status: BILLING_REFUND_STATUS.COMPLETED,
                completedAt: { $gte: range.from, $lt: range.to },
              },
            },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: "%Y-%m-%d",
                    date: "$completedAt",
                    timezone: ADMIN_TIMEZONE,
                  },
                },
                amount: { $sum: "$amount" },
              },
            },
            { $sort: { _id: 1 } },
          ],
          pending: [
            {
              $match: {
                status: { $in: BILLING_REFUND_RESERVING_STATUSES },
                createdAt: { $gte: range.from, $lt: range.to },
              },
            },
            {
              $group: {
                _id: null,
                amount: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
          ],
          byStatus: [
            {
              $match: { createdAt: { $gte: range.from, $lt: range.to } },
            },
            {
              $group: {
                _id: "$status",
                amount: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]).exec(),
  ]);

  const invoices = facetOf(invoiceRows);
  const payments = facetOf(paymentRows);
  const refunds = facetOf(refundRows);

  const collectedAmount = amountOf(payments.collected);
  const completedRefundAmount = amountOf(refunds.completed);
  const netCollected = moneyAtLeastZero(collectedAmount - completedRefundAmount);
  const invoiceStatusMap = statusMapFrom(invoices.byStatus);
  const paymentStatusMap = statusMapFrom(payments.byStatus);
  const refundStatusMap = statusMapFrom(refunds.byStatus);
  const paymentMethodMap = amountMapFrom(payments.byMethod);
  const invoiceSourceMap = amountMapFrom(invoices.bySource);

  const trend = buildDailyTrend(
    range,
    dayMapFrom(payments.byDay),
    dayMapFrom(refunds.completedByDay),
  );

  return {
    range: rangeResponse(range),
    timezone: ADMIN_TIMEZONE,
    currency: BILLING_CURRENCY,
    invoiced: {
      amount: amountOf(invoices.totals),
      count: countOf(invoices.totals),
    },
    collected: {
      amount: collectedAmount,
      count: countOf(payments.collected),
    },
    completedRefunds: {
      amount: completedRefundAmount,
      count: countOf(refunds.completed),
    },
    pendingRefunds: {
      amount: amountOf(refunds.pending),
      count: countOf(refunds.pending),
    },
    netCollected,
    outstanding: {
      amount: amountOf(invoices.outstanding),
      count: countOf(invoices.outstanding),
    },
    invoiceCounts: {
      partiallyPaid: countOf(invoices.partiallyPaid),
      fullyPaid: countOf(invoices.fullyPaid),
      overdue: countOf(invoices.overdue),
      unpaid: invoiceStatusMap.get("unpaid") || 0,
      issued: invoiceStatusMap.get("issued") || 0,
      refunded: invoiceStatusMap.get("refunded") || 0,
    },
    invoiceStatusDistribution: statusDistribution(
      [
        "draft",
        "issued",
        "unpaid",
        "partially_paid",
        "paid",
        "overdue",
        "cancelled",
        "refunded",
      ],
      invoiceStatusMap,
    ),
    paymentStatusDistribution: statusDistribution(
      PAYMENT_STATUSES,
      paymentStatusMap,
    ),
    refundStatusDistribution: statusDistribution(
      Object.values(BILLING_REFUND_STATUS),
      refundStatusMap,
    ),
    paymentMethods: [...paymentMethodMap.entries()]
      .map(([method, value]) => ({ method, ...value }))
      .sort((left, right) => right.amount - left.amount),
    invoiceSources: [...invoiceSourceMap.entries()]
      .map(([sourceType, value]) => ({ sourceType, ...value }))
      .sort((left, right) => right.amount - left.amount),
    trend,
  };
};

export const getAdminBillingOverview = async ({ from, to, days } = {}) => {
  const range = resolveRange({ from, to, days });
  return buildAdminFinancialMetrics(range);
};

export const getAdminRevenueReport = async ({ from, to, days } = {}) => {
  const range = resolveRange({ from, to, days });
  const metrics = await buildAdminFinancialMetrics(range);

  return {
    range: metrics.range,
    timezone: metrics.timezone,
    currency: metrics.currency,
    grossCollections: metrics.collected.amount,
    completedRefunds: metrics.completedRefunds.amount,
    netCollections: metrics.netCollected,
    invoiced: metrics.invoiced.amount,
    outstanding: metrics.outstanding.amount,
    collections: metrics.collected,
    refunds: metrics.completedRefunds,
    invoiceCounts: metrics.invoiceCounts,
    periods: {
      daily: metrics.trend,
      weekly: aggregatePeriods(metrics.trend, startOfIsoWeek, "weekStart"),
      monthly: aggregatePeriods(
        metrics.trend,
        (date) => date.slice(0, 7),
        "month",
      ),
    },
    breakdowns: {
      paymentMethods: metrics.paymentMethods,
      invoiceSources: metrics.invoiceSources,
      invoiceStatuses: metrics.invoiceStatusDistribution,
      paymentStatuses: metrics.paymentStatusDistribution,
      refundStatuses: metrics.refundStatusDistribution,
    },
    reconciliation: {
      source: {
        invoiced: "invoice.issuedAt",
        collected: "payment.transactionAt",
        refunded: "refund.completedAt (completed only)",
        outstanding: "invoice.balance for unpaid, partially paid and overdue",
      },
      invoiced: metrics.invoiced.amount,
      collected: metrics.collected.amount,
      completedRefunds: metrics.completedRefunds.amount,
      netCollected: metrics.netCollected,
      outstanding: metrics.outstanding.amount,
    },
  };
};

const resolveListRange = ({ from, to, days } = {}) => {
  if (!from && !to && !days) return {};
  const range = resolveRange({ from, to, days });
  return { from: range.from, to: range.to };
};

export const listAdminInvoices = ({ actorId, from, to, days, ...query }) =>
  listBillingInvoices({
    staffId: actorId,
    ...query,
    ...resolveListRange({ from, to, days }),
  });

export const listAdminPayments = ({ actorId, from, to, days, ...query }) =>
  listBillingPayments({
    staffId: actorId,
    ...query,
    ...resolveListRange({ from, to, days }),
  });

export const listAdminRefunds = ({ actorId, from, to, days, ...query }) =>
  listBillingRefunds({
    staffId: actorId,
    ...query,
    ...resolveListRange({ from, to, days }),
  });

export const getAdminInvoiceDetails = ({ actorId, invoiceId }) =>
  getBillingInvoiceDetails({ staffId: actorId, invoiceId });

export const getAdminInvoiceDocument = ({ actorId, invoiceId, download }) =>
  getBillingInvoiceDocument({ staffId: actorId, invoiceId, download });

export const getAdminPaymentDetails = ({ actorId, paymentId }) =>
  getBillingPaymentDetails({ staffId: actorId, paymentId });

export const getAdminPaymentReceipt = ({ actorId, paymentId }) =>
  getBillingPaymentReceipt({ staffId: actorId, paymentId });

export const getAdminRefundDetails = ({ actorId, refundId }) =>
  getBillingRefundDetails({ staffId: actorId, refundId });

export const approveAdminRefund = ({ actorId, refundId, note }) =>
  approveBillingRefund({ staffId: actorId, refundId, note });

export const rejectAdminRefund = ({ actorId, refundId, reason }) =>
  rejectBillingRefund({ staffId: actorId, refundId, reason });

export const processAdminRefund = ({ actorId, refundId, reference, note }) =>
  processBillingRefund({ staffId: actorId, refundId, reference, note });

export const completeAdminRefund = ({ actorId, refundId, reference, note }) =>
  completeBillingRefund({ staffId: actorId, refundId, reference, note });

export const failAdminRefund = ({ actorId, refundId, reason }) =>
  failBillingRefund({ staffId: actorId, refundId, reason });

export const adminFinancialServiceInternal = {
  COLLECTED_PAYMENT_STATUSES,
  INVOICED_EXCLUDED_STATUSES,
  OUTSTANDING_INVOICE_STATUSES,
  buildDailyTrend,
  aggregatePeriods,
  startOfIsoWeek,
};
