import express from "express";

import {
  approveAdminRefundController,
  completeAdminRefundController,
  failAdminRefundController,
  getAdminBillingOverviewController,
  getAdminInvoiceDetailsController,
  getAdminInvoiceDocumentController,
  getAdminPaymentDetailsController,
  getAdminPaymentReceiptController,
  getAdminRefundDetailsController,
  getAdminRevenueReportController,
  listAdminInvoicesController,
  listAdminPaymentsController,
  listAdminRefundsController,
  processAdminRefundController,
  rejectAdminRefundController,
} from "../../controllers/adminFinancial.controller.js";
import { ADMIN_PERMISSIONS } from "../../constants/admin.js";
import { USER_ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeAdmin } from "../../middleware/authorizeAdmin.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";

const router = express.Router();

// All financial administration routes require an authenticated administrator.
// Each route then enforces its own granular permission so invoice readability
// does not imply payment, refund or reporting access.
router.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));

router.get(
  "/overview",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_OVERVIEW_VIEW),
  getAdminBillingOverviewController,
);

router.get(
  "/invoices",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW),
  listAdminInvoicesController,
);
router.get(
  "/invoices/:invoiceId",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW),
  getAdminInvoiceDetailsController,
);
router.get(
  "/invoices/:invoiceId/document",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_INVOICES_VIEW),
  getAdminInvoiceDocumentController,
);

router.get(
  "/payments",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW),
  listAdminPaymentsController,
);
router.get(
  "/payments/:paymentId",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW),
  getAdminPaymentDetailsController,
);
router.get(
  "/payments/:paymentId/receipt",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_PAYMENTS_VIEW),
  getAdminPaymentReceiptController,
);

router.get(
  "/refunds",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW),
  listAdminRefundsController,
);
router.get(
  "/refunds/:refundId",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REFUNDS_VIEW),
  getAdminRefundDetailsController,
);

router.post(
  "/refunds/:refundId/approve",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE),
  approveAdminRefundController,
);
router.post(
  "/refunds/:refundId/reject",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE),
  rejectAdminRefundController,
);
router.post(
  "/refunds/:refundId/process",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS),
  processAdminRefundController,
);
router.post(
  "/refunds/:refundId/complete",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS),
  completeAdminRefundController,
);
router.post(
  "/refunds/:refundId/fail",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS),
  failAdminRefundController,
);

router.get(
  "/reports/revenue",
  authorizeAdmin(ADMIN_PERMISSIONS.FINANCE_REPORTS_VIEW),
  getAdminRevenueReportController,
);

export default router;
