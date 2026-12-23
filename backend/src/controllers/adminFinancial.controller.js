import {
  approveAdminRefund,
  completeAdminRefund,
  failAdminRefund,
  getAdminBillingOverview,
  getAdminInvoiceDetails,
  getAdminInvoiceDocument,
  getAdminPaymentDetails,
  getAdminPaymentReceipt,
  getAdminRefundDetails,
  getAdminRevenueReport,
  listAdminInvoices,
  listAdminPayments,
  listAdminRefunds,
  processAdminRefund,
  rejectAdminRefund,
} from "../services/adminFinancial.service.js";
import { patientDocumentDownloadQuerySchema } from "../validators/patientDocument.validators.js";
import {
  adminFinanceInvoiceListQuerySchema,
  adminFinanceInvoiceParamsSchema,
  adminFinanceOverviewQuerySchema,
  adminFinancePaymentListQuerySchema,
  adminFinancePaymentParamsSchema,
  adminFinanceRefundApproveSchema,
  adminFinanceRefundCompleteSchema,
  adminFinanceRefundFailSchema,
  adminFinanceRefundListQuerySchema,
  adminFinanceRefundParamsSchema,
  adminFinanceRefundProcessSchema,
  adminFinanceRefundRejectSchema,
  adminFinanceReportQuerySchema,
} from "../validators/adminFinancial.validators.js";

const validationErrorResponse = (res, error) =>
  res.status(400).json({
    success: false,
    message: "Request validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });

const parse = (schema, value, res) => {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    validationErrorResponse(res, parsed.error);
    return null;
  }

  return parsed.data;
};

const ok = (res, message, data, status = 200) =>
  res.status(status).json({ success: true, message, data });

export const getAdminBillingOverviewController = async (req, res) => {
  const query = parse(adminFinanceOverviewQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getAdminBillingOverview(query);
  return ok(res, "Billing overview retrieved successfully.", data);
};

export const getAdminRevenueReportController = async (req, res) => {
  const query = parse(adminFinanceReportQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getAdminRevenueReport(query);
  return ok(res, "Revenue report retrieved successfully.", data);
};

export const listAdminInvoicesController = async (req, res) => {
  const query = parse(adminFinanceInvoiceListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listAdminInvoices({ actorId: req.user.id, ...query });
  return ok(res, "Invoices retrieved successfully.", data);
};

export const getAdminInvoiceDetailsController = async (req, res) => {
  const params = parse(adminFinanceInvoiceParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getAdminInvoiceDetails({
    actorId: req.user.id,
    invoiceId: params.invoiceId,
  });
  return ok(res, "Invoice retrieved successfully.", data);
};

export const getAdminInvoiceDocumentController = async (req, res) => {
  const params = parse(adminFinanceInvoiceParamsSchema, req.params, res);
  if (!params) return undefined;
  const query = parse(patientDocumentDownloadQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getAdminInvoiceDocument({
    actorId: req.user.id,
    invoiceId: params.invoiceId,
    download: Boolean(query.download),
  });
  return ok(res, "Invoice document access retrieved successfully.", data);
};

export const listAdminPaymentsController = async (req, res) => {
  const query = parse(adminFinancePaymentListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listAdminPayments({ actorId: req.user.id, ...query });
  return ok(res, "Payments retrieved successfully.", data);
};

export const getAdminPaymentDetailsController = async (req, res) => {
  const params = parse(adminFinancePaymentParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getAdminPaymentDetails({
    actorId: req.user.id,
    paymentId: params.paymentId,
  });
  return ok(res, "Payment retrieved successfully.", data);
};

export const getAdminPaymentReceiptController = async (req, res) => {
  const params = parse(adminFinancePaymentParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getAdminPaymentReceipt({
    actorId: req.user.id,
    paymentId: params.paymentId,
  });
  return ok(res, "Payment receipt retrieved successfully.", data);
};

export const listAdminRefundsController = async (req, res) => {
  const query = parse(adminFinanceRefundListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listAdminRefunds({ actorId: req.user.id, ...query });
  return ok(res, "Refunds retrieved successfully.", data);
};

export const getAdminRefundDetailsController = async (req, res) => {
  const params = parse(adminFinanceRefundParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getAdminRefundDetails({
    actorId: req.user.id,
    refundId: params.refundId,
  });
  return ok(res, "Refund retrieved successfully.", data);
};

export const approveAdminRefundController = async (req, res) => {
  const params = parse(adminFinanceRefundParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(adminFinanceRefundApproveSchema, req.body, res);
  if (!body) return undefined;

  const data = await approveAdminRefund({
    actorId: req.user.id,
    refundId: params.refundId,
    note: body.note,
  });
  return ok(res, "Refund approved successfully.", data);
};

export const rejectAdminRefundController = async (req, res) => {
  const params = parse(adminFinanceRefundParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(adminFinanceRefundRejectSchema, req.body, res);
  if (!body) return undefined;

  const data = await rejectAdminRefund({
    actorId: req.user.id,
    refundId: params.refundId,
    reason: body.reason,
  });
  return ok(res, "Refund rejected successfully.", data);
};

export const processAdminRefundController = async (req, res) => {
  const params = parse(adminFinanceRefundParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(adminFinanceRefundProcessSchema, req.body, res);
  if (!body) return undefined;

  const data = await processAdminRefund({
    actorId: req.user.id,
    refundId: params.refundId,
    reference: body.reference,
    note: body.note,
  });
  return ok(res, "Refund moved to processing.", data);
};

export const completeAdminRefundController = async (req, res) => {
  const params = parse(adminFinanceRefundParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(adminFinanceRefundCompleteSchema, req.body, res);
  if (!body) return undefined;

  const data = await completeAdminRefund({
    actorId: req.user.id,
    refundId: params.refundId,
    reference: body.reference,
    note: body.note,
  });
  return ok(res, "Refund completed successfully.", data);
};

export const failAdminRefundController = async (req, res) => {
  const params = parse(adminFinanceRefundParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(adminFinanceRefundFailSchema, req.body, res);
  if (!body) return undefined;

  const data = await failAdminRefund({
    actorId: req.user.id,
    refundId: params.refundId,
    reason: body.reason,
  });
  return ok(res, "Refund marked as failed.", data);
};
