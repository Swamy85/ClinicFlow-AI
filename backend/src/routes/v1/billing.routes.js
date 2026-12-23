import express from "express";

import {
  addBillingFollowUpController,
  approveBillingRefundController,
  cancelBillingInvoiceController,
  cancelBillingRefundController,
  completeBillingRefundController,
  createBillingInvoiceController,
  failBillingRefundController,
  getBillingDashboardController,
  getBillingInvoiceDetailsController,
  getBillingInvoiceDocumentController,
  getBillingPaymentDetailsController,
  getBillingPaymentReceiptController,
  getBillingRefundDetailsController,
  issueBillingInvoiceController,
  listBillingInvoicesController,
  listBillingPaymentsController,
  listBillingRefundsController,
  listConsultationChargesController,
  listLabChargesController,
  listOutstandingInvoicesController,
  processBillingRefundController,
  recordBillingPaymentController,
  rejectBillingRefundController,
  requestBillingRefundController,
  searchBillingPatientsController,
} from "../../controllers/billing.controller.js";
import { STAFF_PERMISSIONS } from "../../constants/permissions.js";
import { USER_ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { authorizeStaff } from "../../middleware/authorizeStaff.middleware.js";
import validate from "../../middleware/validate.middleware.js";
import {
  billingInvoiceCancelSchema,
  billingInvoiceCreateSchema,
  billingInvoiceFollowUpSchema,
  billingPaymentCreateSchema,
  billingRefundApproveSchema,
  billingRefundCancelSchema,
  billingRefundCompleteSchema,
  billingRefundCreateSchema,
  billingRefundFailSchema,
  billingRefundProcessSchema,
  billingRefundRejectSchema,
} from "../../validators/billing.validators.js";

const router = express.Router();

// Every billing route requires an authenticated staff account with billing
// view access. Sensitive actions add their own explicit permission below.
router.use(
  authenticate,
  authorizeRoles(USER_ROLES.STAFF),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_VIEW),
);

router.get("/dashboard", getBillingDashboardController);

router.get("/patients", searchBillingPatientsController);
router.get("/charges/consultations", listConsultationChargesController);
router.get("/charges/lab-tests", listLabChargesController);

router.get("/invoices", listBillingInvoicesController);
router.post(
  "/invoices",
  validate(billingInvoiceCreateSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_CREATE),
  createBillingInvoiceController,
);
router.get("/invoices/:invoiceId", getBillingInvoiceDetailsController);
router.post(
  "/invoices/:invoiceId/issue",
  authorizeStaff(STAFF_PERMISSIONS.BILLING_CREATE),
  issueBillingInvoiceController,
);
router.post(
  "/invoices/:invoiceId/cancel",
  validate(billingInvoiceCancelSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_CREATE),
  cancelBillingInvoiceController,
);
router.post(
  "/invoices/:invoiceId/follow-up",
  validate(billingInvoiceFollowUpSchema),
  addBillingFollowUpController,
);
router.get("/invoices/:invoiceId/document", getBillingInvoiceDocumentController);
router.post(
  "/invoices/:invoiceId/payments",
  validate(billingPaymentCreateSchema),
  authorizeStaff(STAFF_PERMISSIONS.PAYMENT_RECORD),
  recordBillingPaymentController,
);

router.get("/outstanding", listOutstandingInvoicesController);

router.get("/payments", listBillingPaymentsController);
router.get("/payments/:paymentId", getBillingPaymentDetailsController);
router.get("/payments/:paymentId/receipt", getBillingPaymentReceiptController);

router.get("/refunds", listBillingRefundsController);
router.post(
  "/refunds",
  validate(billingRefundCreateSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_REFUND_REQUEST),
  requestBillingRefundController,
);
router.get("/refunds/:refundId", getBillingRefundDetailsController);
router.post(
  "/refunds/:refundId/approve",
  validate(billingRefundApproveSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_REFUND_APPROVE),
  approveBillingRefundController,
);
router.post(
  "/refunds/:refundId/reject",
  validate(billingRefundRejectSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_REFUND_APPROVE),
  rejectBillingRefundController,
);
router.post(
  "/refunds/:refundId/process",
  validate(billingRefundProcessSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_REFUND_PROCESS),
  processBillingRefundController,
);
router.post(
  "/refunds/:refundId/complete",
  validate(billingRefundCompleteSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_REFUND_PROCESS),
  completeBillingRefundController,
);
router.post(
  "/refunds/:refundId/fail",
  validate(billingRefundFailSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_REFUND_PROCESS),
  failBillingRefundController,
);
router.post(
  "/refunds/:refundId/cancel",
  validate(billingRefundCancelSchema),
  authorizeStaff(STAFF_PERMISSIONS.BILLING_REFUND_REQUEST),
  cancelBillingRefundController,
);

export default router;
