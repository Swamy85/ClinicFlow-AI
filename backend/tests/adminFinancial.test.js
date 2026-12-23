import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Invoice from "../src/models/Invoice.js";
import Payment from "../src/models/Payment.js";
import Refund from "../src/models/Refund.js";
import Session from "../src/models/Session.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ADMIN_DEMO_PERMISSIONS,
  ADMIN_FINANCIAL_MANAGEMENT_PERMISSIONS,
  ADMIN_PERMISSIONS,
  ADMIN_TIMEZONE,
} from "../src/constants/admin.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";
import {
  getAdminBillingOverview,
  getAdminRevenueReport,
  listAdminInvoices,
  listAdminPayments,
  listAdminRefunds,
} from "../src/services/adminFinancial.service.js";
import {
  adminFinanceInvoiceListQuerySchema,
  adminFinanceOverviewQuerySchema,
  adminFinancePaymentListQuerySchema,
  adminFinanceRefundCompleteSchema,
  adminFinanceRefundListQuerySchema,
  adminFinanceRefundRejectSchema,
} from "../src/validators/adminFinancial.validators.js";

const ADMIN_ID = "64f000000000000000000901";
const OTHER_ID = "64f000000000000000000902";
const INVOICE_ID = "64f000000000000000000903";
const PAYMENT_ID = "64f000000000000000000904";
const REFUND_ID = "64f000000000000000000905";

const oid = (value) => new mongoose.Types.ObjectId(value);
const cookie = `${AUTH_CONFIG.cookie.name}=${"b".repeat(64)}`;

const adminUser = (overrides = {}) => ({
  _id: oid(ADMIN_ID),
  fullName: "Ava Administrator",
  email: "ava.admin@example.test",
  role: USER_ROLES.ADMIN,
  designation: null,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  ...overrides,
});

const patientUser = {
  _id: "64f000000000000000000906",
  fullName: "Pat Patient",
  email: "pat.patient@example.test",
  role: USER_ROLES.PATIENT,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
};

const withSession = async (user, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: "admin-finance-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: user,
    }),
  });

  try {
    return await callback();
  } finally {
    Session.findOne = original;
  }
};

const withStubs = async (stubs, callback) => {
  const originals = stubs.map(([object, key]) => [object, key, object[key]]);
  stubs.forEach(([object, key, implementation]) => {
    object[key] = implementation;
  });

  try {
    return await callback();
  } finally {
    originals.forEach(([object, key, original]) => {
      object[key] = original;
    });
  }
};

const aggregate = (value) => ({ exec: async () => value });

const listChain = (value) => ({
  select() {
    return this;
  },
  populate() {
    return this;
  },
  sort() {
    return this;
  },
  skip() {
    return this;
  },
  limit() {
    return this;
  },
  lean: async () => value,
});

const invoiceOverviewFacet = {
  totals: [{ amount: 1000, count: 4 }],
  byStatus: [
    { _id: "issued", amount: 300, count: 1 },
    { _id: "partially_paid", amount: 400, count: 1 },
    { _id: "paid", amount: 300, count: 2 },
  ],
  outstanding: [{ amount: 400, count: 2 }],
  partiallyPaid: [{ count: 1 }],
  fullyPaid: [{ count: 2 }],
  overdue: [{ count: 0 }],
  bySource: [
    { _id: "consultation", amount: 700, count: 3 },
    { _id: "lab_test", amount: 300, count: 1 },
  ],
};

const paymentOverviewFacet = {
  collected: [{ amount: 600, count: 3 }],
  byStatus: [
    { _id: "successful", amount: 500, count: 2 },
    { _id: "failed", amount: 200, count: 1 },
    { _id: "pending", amount: 100, count: 1 },
  ],
  byMethod: [
    { _id: "cash", amount: 400, count: 2 },
    { _id: "upi", amount: 200, count: 1 },
  ],
  byDay: [{ _id: "2026-12-08", amount: 600 }],
};

const refundOverviewFacet = {
  completed: [{ amount: 100, count: 1 }],
  completedByDay: [{ _id: "2026-12-08", amount: 100 }],
  pending: [{ amount: 250, count: 1 }],
  byStatus: [
    { _id: "completed", amount: 100, count: 1 },
    { _id: "pending_approval", amount: 250, count: 1 },
  ],
};

const financialStubs = (overrides = {}) => [
  [Invoice, "aggregate", () => aggregate([overrides.invoice || invoiceOverviewFacet])],
  [Payment, "aggregate", () => aggregate([overrides.payment || paymentOverviewFacet])],
  [Refund, "aggregate", () => aggregate([overrides.refund || refundOverviewFacet])],
];

const listStubs = (capture = {}) => [
  [
    Invoice,
    "find",
    (filter) => {
      capture.invoiceFilter = filter;
      return listChain([]);
    },
  ],
  [Invoice, "countDocuments", async () => 0],
  [
    Payment,
    "find",
    (filter) => {
      capture.paymentFilter = filter;
      return listChain([]);
    },
  ],
  [Payment, "countDocuments", async () => 0],
  [
    Refund,
    "find",
    (filter) => {
      capture.refundFilter = filter;
      return listChain([]);
    },
  ],
  [Refund, "countDocuments", async () => 0],
];

describe("Admin financial permissions and validation", () => {
  it("exposes granular financial permissions and grants them to the demo admin", () => {
    const expected = [
      "FINANCE_OVERVIEW_VIEW",
      "FINANCE_INVOICES_VIEW",
      "FINANCE_PAYMENTS_VIEW",
      "FINANCE_REFUNDS_VIEW",
      "FINANCE_REFUNDS_APPROVE",
      "FINANCE_REFUNDS_PROCESS",
      "FINANCE_REPORTS_VIEW",
    ];

    for (const key of expected) {
      assert.equal(typeof ADMIN_PERMISSIONS[key], "string");
      assert.equal(
        ADMIN_FINANCIAL_MANAGEMENT_PERMISSIONS.includes(ADMIN_PERMISSIONS[key]),
        true,
      );
      assert.equal(
        ADMIN_DEMO_PERMISSIONS.includes(ADMIN_PERMISSIONS[key]),
        true,
      );
    }

    assert.equal(
      ADMIN_DEMO_PERMISSIONS.includes(ADMIN_PERMISSIONS.FINANCE_VIEW),
      true,
    );
  });

  it("validates overview and report date ranges", () => {
    assert.equal(
      adminFinanceOverviewQuerySchema.safeParse({ days: "30" }).success,
      true,
    );
    assert.equal(
      adminFinanceOverviewQuerySchema.safeParse({
        from: "2026-12-01",
        to: "2026-12-08",
      }).success,
      true,
    );
    assert.equal(
      adminFinanceOverviewQuerySchema.safeParse({ from: "2026-12-08" }).success,
      false,
    );
    assert.equal(
      adminFinanceOverviewQuerySchema.safeParse({
        from: "2026-12-08",
        to: "2026-12-01",
      }).success,
      false,
    );
    assert.equal(
      adminFinanceOverviewQuerySchema.safeParse({ days: "200" }).success,
      false,
    );
    assert.equal(
      adminFinanceOverviewQuerySchema.safeParse({ unknown: "value" }).success,
      false,
    );
  });

  it("validates invoice list filters and bounded pagination", () => {
    const valid = adminFinanceInvoiceListQuerySchema.safeParse({
      status: "paid",
      sort: "balance",
      order: "asc",
      page: "2",
      limit: "10",
    });
    assert.equal(valid.success, true);
    assert.equal(valid.data.page, 2);
    assert.equal(valid.data.limit, 10);

    assert.equal(
      adminFinanceInvoiceListQuerySchema.safeParse({ status: "archived" })
        .success,
      false,
    );
    assert.equal(
      adminFinanceInvoiceListQuerySchema.safeParse({ sort: "createdAt" })
        .success,
      false,
    );
    assert.equal(
      adminFinanceInvoiceListQuerySchema.safeParse({ order: "sideways" })
        .success,
      false,
    );
    assert.equal(
      adminFinanceInvoiceListQuerySchema.safeParse({ page: "0" }).success,
      false,
    );
    assert.equal(
      adminFinanceInvoiceListQuerySchema.safeParse({ limit: "51" }).success,
      false,
    );
    assert.equal(
      adminFinanceInvoiceListQuerySchema.safeParse({ extra: "1" }).success,
      false,
    );
  });

  it("validates payment methods and refund statuses", () => {
    assert.equal(
      adminFinancePaymentListQuerySchema.safeParse({ paymentMethod: "cash" })
        .success,
      true,
    );
    assert.equal(
      adminFinancePaymentListQuerySchema.safeParse({ paymentMethod: "cheque" })
        .success,
      false,
    );
    assert.equal(
      adminFinancePaymentListQuerySchema.safeParse({ invoiceId: "not-an-id" })
        .success,
      false,
    );

    assert.equal(
      adminFinanceRefundListQuerySchema.safeParse({
        status: "pending_approval",
      }).success,
      true,
    );
    assert.equal(
      adminFinanceRefundListQuerySchema.safeParse({ status: "unknown" }).success,
      false,
    );
  });

  it("requires reasons and references for consequential refund actions", () => {
    assert.equal(adminFinanceRefundRejectSchema.safeParse({}).success, false);
    assert.equal(
      adminFinanceRefundRejectSchema.safeParse({ reason: "   " }).success,
      false,
    );
    assert.equal(
      adminFinanceRefundRejectSchema.safeParse({ reason: "Duplicate request" })
        .success,
      true,
    );

    assert.equal(adminFinanceRefundCompleteSchema.safeParse({}).success, false);
    assert.equal(
      adminFinanceRefundCompleteSchema.safeParse({
        reference: "UPI-REF-1234",
      }).success,
      true,
    );
    assert.equal(
      adminFinanceRefundCompleteSchema.safeParse({
        reference: "UPI-REF-1234",
        unexpected: true,
      }).success,
      false,
    );
  });
});

describe("Admin billing overview aggregation", () => {
  it("derives invoiced, collected, refunded, net and outstanding totals", async () => {
    await withStubs(financialStubs(), async () => {
      const data = await getAdminBillingOverview({
        from: "2026-12-08",
        to: "2026-12-08",
      });

      assert.equal(data.currency, "INR");
      assert.equal(data.timezone, ADMIN_TIMEZONE);
      assert.equal(data.invoiced.amount, 1000);
      assert.equal(data.invoiced.count, 4);
      assert.equal(data.collected.amount, 600);
      assert.equal(data.collected.count, 3);
      assert.equal(data.completedRefunds.amount, 100);
      assert.equal(data.completedRefunds.count, 1);
      assert.equal(data.pendingRefunds.amount, 250);
      assert.equal(data.pendingRefunds.count, 1);
      assert.equal(data.netCollected, 500);
      assert.equal(data.outstanding.amount, 400);
      assert.equal(data.outstanding.count, 2);

      assert.equal(data.invoiceCounts.partiallyPaid, 1);
      assert.equal(data.invoiceCounts.fullyPaid, 2);
      assert.equal(data.invoiceCounts.overdue, 0);

      assert.equal(data.paymentMethods[0].method, "cash");
      assert.equal(data.paymentMethods[0].amount, 400);
      assert.equal(data.invoiceSources[0].sourceType, "consultation");
      assert.equal(data.invoiceSources[0].amount, 700);

      assert.equal(data.trend.length, 1);
      assert.equal(data.trend[0].date, "2026-12-08");
      assert.equal(data.trend[0].collected, 600);
      assert.equal(data.trend[0].refunded, 100);
      assert.equal(data.trend[0].net, 500);
    });
  });

  it("uses clinic timezone boundaries and the correct timestamp fields", async () => {
    const pipelines = {};

    const stubs = [
      [
        Invoice,
        "aggregate",
        (pipeline) => {
          pipelines.invoice = pipeline;
          return aggregate([invoiceOverviewFacet]);
        },
      ],
      [
        Payment,
        "aggregate",
        (pipeline) => {
          pipelines.payment = pipeline;
          return aggregate([paymentOverviewFacet]);
        },
      ],
      [
        Refund,
        "aggregate",
        (pipeline) => {
          pipelines.refund = pipeline;
          return aggregate([refundOverviewFacet]);
        },
      ],
    ];

    await withStubs(stubs, async () => {
      await getAdminBillingOverview({
        from: "2026-12-08",
        to: "2026-12-08",
      });
    });

    const invoiceRange = pipelines.invoice[0].$match.issuedAt;
    assert.equal(invoiceRange.$gte.toISOString(), "2026-12-07T18:30:00.000Z");
    assert.equal(invoiceRange.$lt.toISOString(), "2026-12-08T18:30:00.000Z");
    assert.deepEqual(pipelines.invoice[0].$match.status, {
      $nin: ["draft", "cancelled"],
    });

    const paymentRange = pipelines.payment[0].$match.transactionAt;
    assert.equal(paymentRange.$gte.toISOString(), "2026-12-07T18:30:00.000Z");
    assert.equal(paymentRange.$lt.toISOString(), "2026-12-08T18:30:00.000Z");

    const completedMatch = pipelines.refund[1].$facet.completed[0].$match;
    assert.equal(
      completedMatch.completedAt.$gte.toISOString(),
      "2026-12-07T18:30:00.000Z",
    );
    assert.equal(completedMatch.status, "completed");

    const byDayGroup = pipelines.payment[1].$facet.byDay[1].$group;
    assert.equal(byDayGroup._id.$dateToString.timezone, ADMIN_TIMEZONE);
  });

  it("returns zeroed metrics and a full empty trend for empty datasets", async () => {
    const emptyStubs = [
      [Invoice, "aggregate", () => aggregate([{}])],
      [Payment, "aggregate", () => aggregate([{}])],
      [Refund, "aggregate", () => aggregate([{}])],
    ];

    await withStubs(emptyStubs, async () => {
      const data = await getAdminBillingOverview({
        from: "2026-12-08",
        to: "2026-12-08",
      });

      assert.equal(data.invoiced.amount, 0);
      assert.equal(data.collected.amount, 0);
      assert.equal(data.completedRefunds.amount, 0);
      assert.equal(data.pendingRefunds.amount, 0);
      assert.equal(data.netCollected, 0);
      assert.equal(data.outstanding.amount, 0);
      assert.equal(data.trend.length, 1);
      assert.equal(data.trend[0].collected, 0);
      assert.equal(data.trend[0].refunded, 0);
      assert.equal(data.trend[0].net, 0);
    });
  });
});

describe("Admin revenue reports", () => {
  it("reconciles reported revenue with the billing overview sources", async () => {
    await withStubs(financialStubs(), async () => {
      const report = await getAdminRevenueReport({
        from: "2026-12-08",
        to: "2026-12-08",
      });

      assert.equal(report.currency, "INR");
      assert.equal(report.grossCollections, 600);
      assert.equal(report.completedRefunds, 100);
      assert.equal(report.netCollections, 500);
      assert.equal(report.invoiced, 1000);
      assert.equal(report.outstanding, 400);

      assert.equal(report.reconciliation.collected, 600);
      assert.equal(report.reconciliation.completedRefunds, 100);
      assert.equal(report.reconciliation.netCollected, 500);
      assert.equal(report.reconciliation.invoiced, 1000);
      assert.equal(report.reconciliation.outstanding, 400);

      assert.equal(report.breakdowns.paymentMethods[0].method, "cash");
      assert.equal(report.breakdowns.invoiceSources[0].sourceType, "consultation");
    });
  });

  it("aggregates daily rows into weekly and monthly periods", async () => {
    await withStubs(financialStubs(), async () => {
      const report = await getAdminRevenueReport({
        from: "2026-12-08",
        to: "2026-12-08",
      });

      assert.equal(report.periods.daily.length, 1);
      assert.equal(report.periods.daily[0].date, "2026-12-08");

      assert.equal(report.periods.weekly.length, 1);
      assert.equal(report.periods.weekly[0].weekStart, "2026-12-07");
      assert.equal(report.periods.weekly[0].collected, 600);
      assert.equal(report.periods.weekly[0].refunded, 100);
      assert.equal(report.periods.weekly[0].net, 500);
      assert.equal(report.periods.weekly[0].days, 1);

      assert.equal(report.periods.monthly.length, 1);
      assert.equal(report.periods.monthly[0].month, "2026-12");
      assert.equal(report.periods.monthly[0].net, 500);
    });
  });
});

describe("Admin financial list filtering", () => {
  it("forwards invoice date bounds as issuedAt", async () => {
    const capture = {};

    await withStubs(listStubs(capture), async () => {
      const result = await listAdminInvoices({
        actorId: ADMIN_ID,
        from: "2026-12-01",
        to: "2026-12-08",
      });

      assert.deepEqual(result.pagination, {
        page: 1,
        limit: 20,
        total: 0,
        pages: 0,
      });
    });

    assert.equal(
      capture.invoiceFilter.issuedAt.$gte.toISOString(),
      "2026-11-30T18:30:00.000Z",
    );
    assert.equal(
      capture.invoiceFilter.issuedAt.$lt.toISOString(),
      "2026-12-08T18:30:00.000Z",
    );
  });

  it("forwards payment date bounds and payment method filter", async () => {
    const capture = {};

    await withStubs(listStubs(capture), async () => {
      await listAdminPayments({
        actorId: ADMIN_ID,
        status: "successful",
        paymentMethod: "cash",
        from: "2026-12-01",
        to: "2026-12-08",
      });
    });

    assert.equal(capture.paymentFilter.status, "successful");
    assert.equal(capture.paymentFilter.paymentMethod, "cash");
    assert.equal(
      capture.paymentFilter.transactionAt.$gte.toISOString(),
      "2026-11-30T18:30:00.000Z",
    );
    assert.equal(
      capture.paymentFilter.transactionAt.$lt.toISOString(),
      "2026-12-08T18:30:00.000Z",
    );
  });

  it("forwards refund date bounds as createdAt and keeps status filters", async () => {
    const capture = {};

    await withStubs(listStubs(capture), async () => {
      await listAdminRefunds({
        actorId: ADMIN_ID,
        status: "pending_approval",
        from: "2026-12-01",
        to: "2026-12-08",
      });
    });

    assert.equal(capture.refundFilter.status, "pending_approval");
    assert.equal(
      capture.refundFilter.createdAt.$gte.toISOString(),
      "2026-11-30T18:30:00.000Z",
    );
    assert.equal(
      capture.refundFilter.createdAt.$lt.toISOString(),
      "2026-12-08T18:30:00.000Z",
    );
  });

  it("omits date bounds when no range is provided", async () => {
    const capture = {};

    await withStubs(listStubs(capture), async () => {
      await listAdminInvoices({ actorId: ADMIN_ID });
      await listAdminPayments({ actorId: ADMIN_ID });
      await listAdminRefunds({ actorId: ADMIN_ID });
    });

    assert.equal("issuedAt" in capture.invoiceFilter, false);
    assert.equal("transactionAt" in capture.paymentFilter, false);
    assert.equal("createdAt" in capture.refundFilter, false);
  });
});

describe("Admin financial route authorization and gating", () => {
  it("rejects unauthenticated and non-admin requests", async () => {
    const unauthenticated = await request(app).get(
      "/api/v1/admin/finance/overview",
    );
    assert.equal(unauthenticated.status, 401);

    await withSession(patientUser, async () => {
      const response = await request(app)
        .get("/api/v1/admin/finance/overview")
        .set("Cookie", cookie);
      assert.equal(response.status, 403);
    });
  });

  it("requires the overview permission for the billing overview", async () => {
    await withSession(adminUser(), async () => {
      const response = await request(app)
        .get("/api/v1/admin/finance/overview")
        .set("Cookie", cookie);
      assert.equal(response.status, 403);
    });

    await withStubs(financialStubs(), () =>
      withSession(
        adminUser({
          adminPermissions: [ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW],
        }),
        async () => {
          const response = await request(app)
            .get("/api/v1/admin/finance/overview")
            .set("Cookie", cookie);
          assert.equal(response.status, 200);
          assert.equal(response.body.data.netCollected, 500);
        },
      ),
    );
  });

  it("keeps invoice, payment and refund read access independent", async () => {
    const invoiceOnly = adminUser({
      adminPermissions: [ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW],
    });

    await withStubs(listStubs(), () =>
      withSession(invoiceOnly, async () => {
        const invoices = await request(app)
          .get("/api/v1/admin/finance/invoices")
          .set("Cookie", cookie);
        assert.equal(invoices.status, 200);

        const payments = await request(app)
          .get("/api/v1/admin/finance/payments")
          .set("Cookie", cookie);
        assert.equal(payments.status, 403);

        const refunds = await request(app)
          .get("/api/v1/admin/finance/refunds")
          .set("Cookie", cookie);
        assert.equal(refunds.status, 403);
      }),
    );

    const refundsOnly = adminUser({
      adminPermissions: [ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW],
    });

    await withStubs(listStubs(), () =>
      withSession(refundsOnly, async () => {
        const refunds = await request(app)
          .get("/api/v1/admin/finance/refunds")
          .set("Cookie", cookie);
        assert.equal(refunds.status, 200);

        const approve = await request(app)
          .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/approve`)
          .send({})
          .set("Cookie", cookie);
        assert.equal(approve.status, 403);
      }),
    );
  });

  it("requires the reports permission for revenue reports", async () => {
    await withSession(
      adminUser({
        adminPermissions: [ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW],
      }),
      async () => {
        const response = await request(app)
          .get("/api/v1/admin/finance/reports/revenue")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      },
    );

    await withStubs(financialStubs(), () =>
      withSession(
        adminUser({
          adminPermissions: [ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW],
        }),
        async () => {
          const response = await request(app)
            .get("/api/v1/admin/finance/reports/revenue")
            .set("Cookie", cookie);
          assert.equal(response.status, 200);
          assert.equal(response.body.data.grossCollections, 600);
        },
      ),
    );
  });

  it("rejects invalid query parameters with validation errors", async () => {
    const fullAccess = adminUser({
      adminPermissions: ADMIN_FINANCIAL_MANAGEMENT_PERMISSIONS,
    });

    await withStubs(listStubs(), () =>
      withSession(fullAccess, async () => {
        const cases = [
          "/api/v1/admin/finance/overview?days=200",
          "/api/v1/admin/finance/overview?from=2026-12-08",
          "/api/v1/admin/finance/invoices?sort=createdAt",
          "/api/v1/admin/finance/invoices?unexpected=1",
          "/api/v1/admin/finance/payments?paymentMethod=cheque",
          "/api/v1/admin/finance/refunds?status=unknown",
        ];

        for (const path of cases) {
          const response = await request(app)
            .get(path)
            .set("Cookie", cookie);
          assert.equal(response.status, 400, `${path} should be rejected`);
          assert.equal(response.body.success, false);
        }
      }),
    );
  });

  it("prevents self-approval and enforces refund state transitions", async () => {
    const approver = adminUser({
      adminPermissions: [ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE],
    });

    const selfStub = [
      [
        Refund,
        "findById",
        () => listChain({
          _id: oid(REFUND_ID),
          status: "pending_approval",
          requestedBy: oid(ADMIN_ID),
        }),
      ],
    ];

    await withStubs(selfStub, () =>
      withSession(approver, async () => {
        const response = await request(app)
          .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/approve`)
          .send({})
          .set("Cookie", cookie);
        assert.equal(response.status, 409);
      }),
    );

    const wrongStateStub = [
      [
        Refund,
        "findById",
        () => listChain({
          _id: oid(REFUND_ID),
          status: "completed",
          requestedBy: oid(OTHER_ID),
        }),
      ],
    ];

    await withStubs(wrongStateStub, () =>
      withSession(approver, async () => {
        const response = await request(app)
          .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/approve`)
          .send({})
          .set("Cookie", cookie);
        assert.equal(response.status, 409);
      }),
    );

    const missingStub = [[Refund, "findById", () => listChain(null)]];
    await withStubs(missingStub, () =>
      withSession(approver, async () => {
        const response = await request(app)
          .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/approve`)
          .send({})
          .set("Cookie", cookie);
        assert.equal(response.status, 404);
      }),
    );
  });

  it("validates refund action bodies before any mutation", async () => {
    const approver = adminUser({
      adminPermissions: [
        ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE,
        ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS,
      ],
    });

    await withSession(approver, async () => {
      const reject = await request(app)
        .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/reject`)
        .send({})
        .set("Cookie", cookie);
      assert.equal(reject.status, 400);

      const approveUnknown = await request(app)
        .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/approve`)
        .send({ unexpected: true })
        .set("Cookie", cookie);
      assert.equal(approveUnknown.status, 400);

      const completeMissing = await request(app)
        .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/complete`)
        .send({})
        .set("Cookie", cookie);
      assert.equal(completeMissing.status, 400);

      const failMissing = await request(app)
        .post(`/api/v1/admin/finance/refunds/${REFUND_ID}/fail`)
        .send({})
        .set("Cookie", cookie);
      assert.equal(failMissing.status, 400);
    });
  });
});
