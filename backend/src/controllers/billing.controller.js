import {
  addBillingFollowUp,
  approveBillingRefund,
  cancelBillingInvoice,
  cancelBillingRefund,
  completeBillingRefund,
  createBillingInvoice,
  failBillingRefund,
  getBillingDashboard,
  getBillingInvoiceDetails,
  getBillingInvoiceDocument,
  getBillingPaymentDetails,
  getBillingPaymentReceipt,
  getBillingRefundDetails,
  getOutstandingInvoices,
  issueBillingInvoice,
  listBillingInvoices,
  listBillingPayments,
  listBillingRefunds,
  listConsultationCharges,
  listLabCharges,
  processBillingRefund,
  recordBillingPayment,
  rejectBillingRefund,
  requestBillingRefund,
  searchBillingPatients,
} from "../services/billing.service.js";
import { STAFF_PERMISSIONS } from "../constants/permissions.js";
import { patientDocumentDownloadQuerySchema } from "../validators/patientDocument.validators.js";
import {
  billingInvoiceCancelSchema,
  billingInvoiceCreateSchema,
  billingInvoiceFollowUpSchema,
  billingInvoiceListQuerySchema,
  billingPatientSearchQuerySchema,
  billingPaymentCreateSchema,
  billingPaymentListQuerySchema,
  billingRefundApproveSchema,
  billingRefundCancelSchema,
  billingRefundCompleteSchema,
  billingRefundCreateSchema,
  billingRefundFailSchema,
  billingRefundListQuerySchema,
  billingRefundProcessSchema,
  billingRefundRejectSchema,
  consultationChargeQuerySchema,
  invoiceIdParamsSchema,
  labChargeQuerySchema,
  outstandingInvoiceListQuerySchema,
  paymentIdParamsSchema,
  refundIdParamsSchema,
} from "../validators/billing.validators.js";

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

const canApproveRefunds = (req) =>
  Array.isArray(req.staffPermissions) &&
  req.staffPermissions.includes(STAFF_PERMISSIONS.BILLING_REFUND_APPROVE);

export const getBillingDashboardController = async (req, res) => {
  const data = await getBillingDashboard({
    staffId: req.user.id,
    canApproveRefunds: canApproveRefunds(req),
  });
  return ok(res, "Billing dashboard retrieved successfully.", data);
};

export const searchBillingPatientsController = async (req, res) => {
  const query = parse(billingPatientSearchQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await searchBillingPatients(query);
  return ok(res, "Patients retrieved successfully.", data);
};

export const listConsultationChargesController = async (req, res) => {
  const query = parse(consultationChargeQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listConsultationCharges(query);
  return ok(res, "Consultation charges retrieved successfully.", data);
};

export const listLabChargesController = async (req, res) => {
  const query = parse(labChargeQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listLabCharges(query);
  return ok(res, "Laboratory charges retrieved successfully.", data);
};

export const createBillingInvoiceController = async (req, res) => {
  const body = parse(billingInvoiceCreateSchema, req.body, res);
  if (!body) return undefined;
  const data = await createBillingInvoice({
    staffId: req.user.id,
    ...body,
  });
  return ok(res, "Invoice created successfully.", data, 201);
};

export const listBillingInvoicesController = async (req, res) => {
  const query = parse(billingInvoiceListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listBillingInvoices({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Invoices retrieved successfully.", data);
};

export const listOutstandingInvoicesController = async (req, res) => {
  const query = parse(outstandingInvoiceListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await getOutstandingInvoices({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Outstanding invoices retrieved successfully.", data);
};

export const getBillingInvoiceDetailsController = async (req, res) => {
  const params = parse(invoiceIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getBillingInvoiceDetails({
    staffId: req.user.id,
    invoiceId: params.invoiceId,
  });
  return ok(res, "Invoice retrieved successfully.", data);
};

export const issueBillingInvoiceController = async (req, res) => {
  const params = parse(invoiceIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await issueBillingInvoice({
    staffId: req.user.id,
    invoiceId: params.invoiceId,
  });
  return ok(res, "Invoice issued successfully.", data);
};

export const cancelBillingInvoiceController = async (req, res) => {
  const params = parse(invoiceIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingInvoiceCancelSchema, req.body, res);
  if (!body) return undefined;
  const data = await cancelBillingInvoice({
    staffId: req.user.id,
    invoiceId: params.invoiceId,
    reason: body.reason,
  });
  return ok(res, "Invoice cancelled successfully.", data);
};

export const addBillingFollowUpController = async (req, res) => {
  const params = parse(invoiceIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingInvoiceFollowUpSchema, req.body, res);
  if (!body) return undefined;
  const data = await addBillingFollowUp({
    staffId: req.user.id,
    invoiceId: params.invoiceId,
    note: body.note,
  });
  return ok(res, "Follow-up activity recorded successfully.", data);
};

export const getBillingInvoiceDocumentController = async (req, res) => {
  const params = parse(invoiceIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const query = parse(patientDocumentDownloadQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await getBillingInvoiceDocument({
    staffId: req.user.id,
    invoiceId: params.invoiceId,
    download: Boolean(query.download),
  });
  return ok(res, "Invoice document access retrieved successfully.", data);
};

export const recordBillingPaymentController = async (req, res) => {
  const params = parse(invoiceIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingPaymentCreateSchema, req.body, res);
  if (!body) return undefined;
  const data = await recordBillingPayment({
    staffId: req.user.id,
    invoiceId: params.invoiceId,
    ...body,
  });
  return ok(res, "Payment recorded successfully.", data, 201);
};

export const listBillingPaymentsController = async (req, res) => {
  const query = parse(billingPaymentListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listBillingPayments({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Payments retrieved successfully.", data);
};

export const getBillingPaymentDetailsController = async (req, res) => {
  const params = parse(paymentIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getBillingPaymentDetails({
    staffId: req.user.id,
    paymentId: params.paymentId,
  });
  return ok(res, "Payment retrieved successfully.", data);
};

export const getBillingPaymentReceiptController = async (req, res) => {
  const params = parse(paymentIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getBillingPaymentReceipt({
    staffId: req.user.id,
    paymentId: params.paymentId,
  });
  return ok(res, "Payment receipt retrieved successfully.", data);
};

export const requestBillingRefundController = async (req, res) => {
  const body = parse(billingRefundCreateSchema, req.body, res);
  if (!body) return undefined;
  const data = await requestBillingRefund({
    staffId: req.user.id,
    ...body,
  });
  return ok(res, "Refund request submitted successfully.", data, 201);
};

export const listBillingRefundsController = async (req, res) => {
  const query = parse(billingRefundListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listBillingRefunds({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Refunds retrieved successfully.", data);
};

export const getBillingRefundDetailsController = async (req, res) => {
  const params = parse(refundIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getBillingRefundDetails({
    staffId: req.user.id,
    refundId: params.refundId,
  });
  return ok(res, "Refund retrieved successfully.", data);
};

export const approveBillingRefundController = async (req, res) => {
  const params = parse(refundIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingRefundApproveSchema, req.body, res);
  if (!body) return undefined;
  const data = await approveBillingRefund({
    staffId: req.user.id,
    refundId: params.refundId,
    note: body.note,
  });
  return ok(res, "Refund approved successfully.", data);
};

export const rejectBillingRefundController = async (req, res) => {
  const params = parse(refundIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingRefundRejectSchema, req.body, res);
  if (!body) return undefined;
  const data = await rejectBillingRefund({
    staffId: req.user.id,
    refundId: params.refundId,
    reason: body.reason,
  });
  return ok(res, "Refund rejected successfully.", data);
};

export const processBillingRefundController = async (req, res) => {
  const params = parse(refundIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingRefundProcessSchema, req.body, res);
  if (!body) return undefined;
  const data = await processBillingRefund({
    staffId: req.user.id,
    refundId: params.refundId,
    reference: body.reference,
    note: body.note,
  });
  return ok(res, "Refund moved to processing.", data);
};

export const completeBillingRefundController = async (req, res) => {
  const params = parse(refundIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingRefundCompleteSchema, req.body, res);
  if (!body) return undefined;
  const data = await completeBillingRefund({
    staffId: req.user.id,
    refundId: params.refundId,
    reference: body.reference,
    note: body.note,
  });
  return ok(res, "Refund completed successfully.", data);
};

export const failBillingRefundController = async (req, res) => {
  const params = parse(refundIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingRefundFailSchema, req.body, res);
  if (!body) return undefined;
  const data = await failBillingRefund({
    staffId: req.user.id,
    refundId: params.refundId,
    reason: body.reason,
  });
  return ok(res, "Refund marked as failed.", data);
};

export const cancelBillingRefundController = async (req, res) => {
  const params = parse(refundIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(billingRefundCancelSchema, req.body, res);
  if (!body) return undefined;
  const data = await cancelBillingRefund({
    staffId: req.user.id,
    refundId: params.refundId,
    reason: body.reason,
  });
  return ok(res, "Refund cancelled successfully.", data);
};
