import Appointment from "../models/Appointment.js";
import Invoice from "../models/Invoice.js";
import Payment, { PAYMENT_STATUSES } from "../models/Payment.js";
import Refund from "../models/Refund.js";
import StaffActivity from "../models/StaffActivity.js";
import StaffTask from "../models/StaffTask.js";
import User from "../models/User.js";
import {
  ADMIN_LIMITS,
  ADMIN_PERMISSIONS,
  ADMIN_TIMEZONE,
  getEffectiveAdminPermissions,
} from "../constants/admin.js";
import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import {
  BILLING_CURRENCY,
  BILLING_REFUND_RESERVING_STATUSES,
  BILLING_REFUND_STATUS,
} from "../constants/billing.js";
import {
  COORDINATOR_DEPARTMENTS,
  COORDINATOR_DEPARTMENT_LABELS,
  getDepartmentForDesignation,
} from "../constants/coordinator.js";
import { USER_ROLES } from "../constants/roles.js";
import {
  STAFF_TASK_STATUS,
  getStaffDesignationLabel,
} from "../constants/staff.js";
import { moneyAtLeastZero, roundMoney } from "../utils/money.js";
import {
  addCalendarDays,
  getLocalDayRange,
  localMidnightToUtc,
} from "../utils/scheduleTime.js";

const OPEN_TASK_STATUSES = Object.freeze([
  STAFF_TASK_STATUS.PENDING,
  STAFF_TASK_STATUS.IN_PROGRESS,
]);

// Payments in these states represent money actually received. Pending,
// processing, failed and cancelled payments are never treated as collected.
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

const sumAmount = (rows) => toMoney(rows?.[0]?.amount || 0);

const countFrom = (rows) => Number(rows?.[0]?.count) || 0;

const facetOf = (rows) => (Array.isArray(rows) ? rows[0] || {} : {});

const statusMapFrom = (rows = []) =>
  new Map(rows.map((row) => [row._id, Number(row.count) || 0]));

const seriesFrom = (rows = []) =>
  new Map(
    rows.map((row) => [
      row._id,
      {
        count: Number(row.count) || 0,
        amount: toMoney(row.amount),
      },
    ])
  );

// Build a fixed, bounded daily series so the client never has to infer gaps.
const buildDailySeries = (fromDate, toDate, rows, mapper) => {
  const values = seriesFrom(rows);
  const series = [];

  for (
    let date = fromDate;
    date <= toDate;
    date = addCalendarDays(date, 1)
  ) {
    series.push({ date, ...mapper(values.get(date) || {}) });
  }

  return series;
};

export const resolveRange = ({ from, to, days } = {}) => {
  const today = getLocalDayRange(ADMIN_TIMEZONE);
  const toDate = to || today.date;

  let resolvedDays = days;

  if (!resolvedDays) {
    if (from) {
      resolvedDays =
        Math.round(
          (Date.parse(`${toDate}T00:00:00.000Z`) -
            Date.parse(`${from}T00:00:00.000Z`)) /
            (24 * 60 * 60 * 1_000)
        ) + 1;
    } else {
      resolvedDays = ADMIN_LIMITS.DEFAULT_RANGE_DAYS;
    }
  }

  const fromDate = from || addCalendarDays(toDate, -(resolvedDays - 1));

  return {
    fromDate,
    toDate,
    days: resolvedDays,
    from: localMidnightToUtc(fromDate, ADMIN_TIMEZONE),
    to: localMidnightToUtc(addCalendarDays(toDate, 1), ADMIN_TIMEZONE),
  };
};

export const rangeResponse = (range) => ({
  from: range.fromDate,
  to: range.toDate,
  days: range.days,
  timezone: ADMIN_TIMEZONE,
});

const buildPatientStats = (rows, range) => {
  const facet = facetOf(rows);
  const statusMap = statusMapFrom(facet.byStatus);
  const total = [...statusMap.values()].reduce((sum, count) => sum + count, 0);

  return {
    total,
    active: statusMap.get("active") || 0,
    inactive: statusMap.get("inactive") || 0,
    suspended: statusMap.get("suspended") || 0,
    pendingVerification: statusMap.get("pending_verification") || 0,
    newInRange: countFrom(facet.newInRange),
    trend: buildDailySeries(
      range.fromDate,
      range.toDate,
      facet.trend,
      (value) => ({ count: value.count || 0 })
    ),
  };
};

const buildDoctorStats = (rows, range) => {
  const facet = facetOf(rows);
  const statusMap = statusMapFrom(facet.byStatus);
  const total = [...statusMap.values()].reduce((sum, count) => sum + count, 0);

  return {
    total,
    active: statusMap.get("active") || 0,
    inactive: statusMap.get("inactive") || 0,
    suspended: statusMap.get("suspended") || 0,
    pendingVerification: statusMap.get("pending_verification") || 0,
    newInRange: countFrom(facet.newInRange),
    bySpecialty: (facet.bySpecialty || []).map((row) => ({
      specialty: row._id,
      count: Number(row.count) || 0,
    })),
    trend: buildDailySeries(
      range.fromDate,
      range.toDate,
      facet.trend,
      (value) => ({ count: value.count || 0 })
    ),
  };
};

const designationDistribution = (rows = []) =>
  rows
    .map((row) => ({
      designation: row._id,
      label: getStaffDesignationLabel(row._id),
      count: Number(row.count) || 0,
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));

const departmentDistribution = (designationRows = []) => {
  const counts = new Map();

  for (const row of designationRows) {
    const department = getDepartmentForDesignation(row._id);
    counts.set(
      department || "unassigned",
      (counts.get(department || "unassigned") || 0) + (Number(row.count) || 0)
    );
  }

  const departments = Object.values(COORDINATOR_DEPARTMENTS).map(
    (department) => ({
      department,
      label: COORDINATOR_DEPARTMENT_LABELS[department],
      count: counts.get(department) || 0,
    })
  );

  return [
    ...departments,
    {
      department: "unassigned",
      label: "Unassigned",
      count: counts.get("unassigned") || 0,
    },
  ];
};

const buildStaffStats = (rows, workloadFacet) => {
  const facet = facetOf(rows);
  const statusMap = statusMapFrom(facet.byStatus);
  const designationRows = facet.byDesignation || [];
  const total = [...statusMap.values()].reduce((sum, count) => sum + count, 0);

  const taskStatusMap = statusMapFrom(workloadFacet.byStatus);
  const pendingTasks = taskStatusMap.get(STAFF_TASK_STATUS.PENDING) || 0;
  const inProgressTasks =
    taskStatusMap.get(STAFF_TASK_STATUS.IN_PROGRESS) || 0;

  const workloadByDepartment = (workloadFacet.byDepartment || []).map(
    (row) => ({
      department: row._id || "unassigned",
      label: row._id
        ? COORDINATOR_DEPARTMENT_LABELS[row._id] || "Unassigned"
        : "Unassigned",
      openTasks: Number(row.open) || 0,
      overdueTasks: Number(row.overdue) || 0,
    })
  );

  return {
    total,
    active: statusMap.get("active") || 0,
    inactive: statusMap.get("inactive") || 0,
    suspended: statusMap.get("suspended") || 0,
    pendingVerification: statusMap.get("pending_verification") || 0,
    byDesignation: designationDistribution(designationRows),
    byDepartment: departmentDistribution(designationRows),
    workload: {
      totalTasks: [...taskStatusMap.values()].reduce(
        (sum, count) => sum + count,
        0
      ),
      openTasks: pendingTasks + inProgressTasks,
      pendingTasks,
      inProgressTasks,
      completedTasks: taskStatusMap.get(STAFF_TASK_STATUS.COMPLETED) || 0,
      cancelledTasks: taskStatusMap.get(STAFF_TASK_STATUS.CANCELLED) || 0,
      overdueTasks: countFrom(workloadFacet.overdue),
      completedInRange: countFrom(workloadFacet.completedInRange),
      byDepartment: workloadByDepartment,
    },
  };
};

const buildAppointmentStats = (rows, range) => {
  const facet = facetOf(rows);
  const statusMap = statusMapFrom(facet.byStatus);
  const statusDistribution = Object.values(APPOINTMENT_STATUS).map(
    (status) => ({
      status,
      count: statusMap.get(status) || 0,
    })
  );

  return {
    total: countFrom(facet.total),
    today: countFrom(facet.today),
    upcoming: countFrom(facet.upcoming),
    rangeTotal: statusDistribution.reduce(
      (sum, item) => sum + item.count,
      0
    ),
    byStatus: {
      pending: statusMap.get(APPOINTMENT_STATUS.PENDING) || 0,
      confirmed: statusMap.get(APPOINTMENT_STATUS.CONFIRMED) || 0,
      cancelled: statusMap.get(APPOINTMENT_STATUS.CANCELLED) || 0,
      completed: statusMap.get(APPOINTMENT_STATUS.COMPLETED) || 0,
      noShow: statusMap.get(APPOINTMENT_STATUS.NO_SHOW) || 0,
    },
    statusDistribution,
    trend: buildDailySeries(
      range.fromDate,
      range.toDate,
      facet.trend,
      (value) => ({ count: value.count || 0 })
    ),
  };
};

const buildRevenueOverview = async (range) => {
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
          invoiced: [
            {
              $group: {
                _id: null,
                amount: { $sum: "$total" },
                count: { $sum: 1 },
              },
            },
          ],
          outstanding: [
            {
              $match: {
                status: { $in: OUTSTANDING_INVOICE_STATUSES },
              },
            },
            {
              $group: {
                _id: null,
                amount: { $sum: "$balance" },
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
            {
              $match: {
                status: { $in: COLLECTED_PAYMENT_STATUSES },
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
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          trend: [
            {
              $match: {
                status: { $in: COLLECTED_PAYMENT_STATUSES },
              },
            },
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
          completedTrend: [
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
        },
      },
    ]).exec(),
  ]);

  const invoices = facetOf(invoiceRows);
  const payments = facetOf(paymentRows);
  const refunds = facetOf(refundRows);

  const invoiced = sumAmount(invoices.invoiced);
  const collected = sumAmount(payments.collected);
  const refunded = sumAmount(refunds.completed);
  const netCollected = moneyAtLeastZero(collected - refunded);
  const outstanding = moneyAtLeastZero(sumAmount(invoices.outstanding));

  const paymentStatusMap = statusMapFrom(payments.byStatus);
  const paymentTrend = seriesFrom(payments.trend);
  const refundTrend = seriesFrom(refunds.completedTrend);

  const trend = buildDailySeries(
    range.fromDate,
    range.toDate,
    [],
    () => ({})
  ).map(({ date }) => {
    const collectedToday = paymentTrend.get(date)?.amount || 0;
    const refundedToday = refundTrend.get(date)?.amount || 0;

    return {
      date,
      collected: toMoney(collectedToday),
      refunded: toMoney(refundedToday),
      net: moneyAtLeastZero(collectedToday - refundedToday),
    };
  });

  return {
    range: rangeResponse(range),
    currency: BILLING_CURRENCY,
    invoiced,
    collected,
    refunded,
    netCollected,
    outstanding,
    paymentsRecorded: countFrom(payments.collected),
    invoicesIssued: countFrom(invoices.invoiced),
    refundsCompleted: countFrom(refunds.completed),
    pendingRefunds: {
      amount: toMoney(refunds.pending?.[0]?.amount || 0),
      count: countFrom(refunds.pending),
    },
    paymentStatusDistribution: PAYMENT_STATUSES.map((status) => ({
      status,
      count: paymentStatusMap.get(status) || 0,
    })),
    trend,
  };
};

const serializeActivityActor = (actor) => {
  if (!actor) return null;

  return {
    id: String(actor._id || actor),
    fullName: actor.fullName || null,
    role: actor.role || null,
    designation: actor.designation || null,
  };
};

// Only operational audit fields are exposed. Clinical notes, diagnoses,
// prescriptions and patient contact details are never selected or serialized.
export const serializeAdminActivity = (activity) => ({
  id: String(activity._id),
  category: activity.category || null,
  action: activity.action || null,
  description: String(activity.description || "").slice(0, 300),
  createdAt: activity.createdAt || null,
  actor: serializeActivityActor(activity.actorId),
  reference:
    activity.referenceType && activity.referenceId
      ? {
          type: activity.referenceType,
          id: String(activity.referenceId),
        }
      : null,
});

const loadRecentActivity = async () =>
  StaffActivity.find({})
    .sort({ createdAt: -1, _id: -1 })
    .limit(ADMIN_LIMITS.DASHBOARD_ACTIVITY_LIMIT)
    .populate({ path: "actorId", select: "fullName role designation" })
    .lean();

const patientAggregation = (range) =>
  User.aggregate([
    { $match: { role: USER_ROLES.PATIENT } },
    {
      $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        newInRange: [
          { $match: { createdAt: { $gte: range.from, $lt: range.to } } },
          { $count: "count" },
        ],
        trend: [
          { $match: { createdAt: { $gte: range.from, $lt: range.to } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: ADMIN_TIMEZONE,
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]).exec();

const doctorAggregation = (range) =>
  User.aggregate([
    { $match: { role: USER_ROLES.DOCTOR } },
    {
      $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        newInRange: [
          { $match: { createdAt: { $gte: range.from, $lt: range.to } } },
          { $count: "count" },
        ],
        bySpecialty: [
          {
            $match: {
              "doctorProfile.specialties.primary": {
                $exists: true,
                $nin: [null, ""],
              },
            },
          },
          {
            $group: {
              _id: "$doctorProfile.specialties.primary",
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1, _id: 1 } },
          { $limit: ADMIN_LIMITS.MAX_TOP_SPECIALTIES },
        ],
        trend: [
          { $match: { createdAt: { $gte: range.from, $lt: range.to } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: ADMIN_TIMEZONE,
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]).exec();

const staffAggregation = () =>
  User.aggregate([
    { $match: { role: USER_ROLES.STAFF } },
    {
      $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        byDesignation: [
          { $group: { _id: "$designation", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
      },
    },
  ]).exec();

const taskAggregation = (range) => {
  const now = new Date();

  return StaffTask.aggregate([
    {
      $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        byDepartment: [
          { $match: { status: { $in: OPEN_TASK_STATUSES } } },
          {
            $group: {
              _id: "$department",
              open: { $sum: 1 },
              overdue: {
                $sum: {
                  $cond: [{ $lt: ["$dueAt", now] }, 1, 0],
                },
              },
            },
          },
        ],
        overdue: [
          {
            $match: {
              status: { $in: OPEN_TASK_STATUSES },
              dueAt: { $lt: now },
            },
          },
          { $count: "count" },
        ],
        completedInRange: [
          {
            $match: {
              status: STAFF_TASK_STATUS.COMPLETED,
              completedAt: { $gte: range.from, $lt: range.to },
            },
          },
          { $count: "count" },
        ],
      },
    },
  ]).exec();
};

const appointmentAggregation = (range) => {
  const today = getLocalDayRange(ADMIN_TIMEZONE);
  const now = new Date();

  return Appointment.aggregate([
    {
      $facet: {
        total: [{ $count: "count" }],
        byStatus: [
          { $match: { scheduledAt: { $gte: range.from, $lt: range.to } } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ],
        today: [
          { $match: { scheduledAt: { $gte: today.start, $lt: today.end } } },
          { $count: "count" },
        ],
        upcoming: [
          {
            $match: {
              scheduledAt: { $gt: now },
              status: {
                $in: [
                  APPOINTMENT_STATUS.PENDING,
                  APPOINTMENT_STATUS.CONFIRMED,
                ],
              },
            },
          },
          { $count: "count" },
        ],
        trend: [
          { $match: { scheduledAt: { $gte: range.from, $lt: range.to } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$scheduledAt",
                  timezone: ADMIN_TIMEZONE,
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]).exec();
};

export const getAdminDashboard = async ({
  permissions,
  from,
  to,
  days,
} = {}) => {
  const range = resolveRange({ from, to, days });
  const granted = getEffectiveAdminPermissions(permissions);
  const canViewFinance = granted.includes(ADMIN_PERMISSIONS.FINANCE_VIEW);
  const canViewActivity = granted.includes(ADMIN_PERMISSIONS.ACTIVITY_VIEW);
  const now = new Date();
  const today = getLocalDayRange(ADMIN_TIMEZONE, now);

  const [
    patientRows,
    doctorRows,
    staffRows,
    taskRows,
    appointmentRows,
  ] = await Promise.all([
    patientAggregation(range),
    doctorAggregation(range),
    staffAggregation(),
    taskAggregation(range),
    appointmentAggregation(range),
  ]);

  const [revenue, recentActivity] = await Promise.all([
    canViewFinance ? buildRevenueOverview(range) : Promise.resolve(null),
    canViewActivity
      ? loadRecentActivity().then((rows) => rows.map(serializeAdminActivity))
      : Promise.resolve([]),
  ]);

  const patients = buildPatientStats(patientRows, range);
  const doctors = buildDoctorStats(doctorRows, range);
  const staff = buildStaffStats(staffRows, facetOf(taskRows));
  const appointments = buildAppointmentStats(appointmentRows, range);

  return {
    date: today.date,
    timezone: ADMIN_TIMEZONE,
    generatedAt: now,
    range: rangeResponse(range),
    access: {
      dashboard: true,
      finance: canViewFinance,
      activity: canViewActivity,
    },
    statistics: {
      totalPatients: patients.total,
      totalDoctors: doctors.total,
      totalStaff: staff.total,
      totalAppointments: appointments.total,
    },
    patients,
    doctors,
    staff,
    appointments,
    revenue,
    recentActivity,
  };
};

export const getAdminRevenueOverview = async ({ from, to, days } = {}) => {
  const range = resolveRange({ from, to, days });
  return buildRevenueOverview(range);
};

export const getAdminActivity = async ({
  page,
  limit,
  category,
  from,
  to,
  days,
} = {}) => {
  const hasRange = Boolean(from || to || days);
  const range = hasRange ? resolveRange({ from, to, days }) : null;
  const filter = {};

  if (category) filter.category = category;
  if (range) filter.createdAt = { $gte: range.from, $lt: range.to };

  const skip = (page - 1) * limit;

  const [activities, total] = await Promise.all([
    StaffActivity.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: "actorId", select: "fullName role designation" })
      .lean(),
    StaffActivity.countDocuments(filter),
  ]);

  return {
    range: range ? rangeResponse(range) : null,
    activities: activities.map(serializeAdminActivity),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};
