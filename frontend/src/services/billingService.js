import api from "./api";

const unwrap = (response) => response.data?.data;

export const getBillingDashboard = async () =>
  unwrap(await api.get("/staff/billing/dashboard"));

export const searchBillingPatients = async ({ q = "", page = 1, limit = 20 } = {}) =>
  unwrap(
    await api.get("/staff/billing/patients", {
      params: { ...(q ? { q } : {}), page, limit },
    }),
  );

export const listConsultationCharges = async ({
  patientId,
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/billing/charges/consultations", {
      params: {
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const listLabCharges = async ({
  patientId,
  orderId,
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/billing/charges/lab-tests", {
      params: {
        ...(patientId ? { patientId } : {}),
        ...(orderId ? { orderId } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const createBillingInvoice = async (payload) =>
  unwrap(await api.post("/staff/billing/invoices", payload));

export const listBillingInvoices = async ({
  status = "all",
  patientId,
  q = "",
  sort = "issuedAt",
  order = "desc",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/billing/invoices", {
      params: {
        status,
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        sort,
        order,
        page,
        limit,
      },
    }),
  );

export const listOutstandingInvoices = async ({
  status = "all",
  patientId,
  q = "",
  sort = "dueDate",
  order = "asc",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/billing/outstanding", {
      params: {
        status,
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        sort,
        order,
        page,
        limit,
      },
    }),
  );

export const getBillingInvoice = async (invoiceId) =>
  unwrap(
    await api.get(
      `/staff/billing/invoices/${encodeURIComponent(invoiceId)}`,
    ),
  );

export const issueBillingInvoice = async (invoiceId) =>
  unwrap(
    await api.post(
      `/staff/billing/invoices/${encodeURIComponent(invoiceId)}/issue`,
    ),
  );

export const cancelBillingInvoice = async (invoiceId, payload) =>
  unwrap(
    await api.post(
      `/staff/billing/invoices/${encodeURIComponent(invoiceId)}/cancel`,
      payload,
    ),
  );

export const addBillingFollowUp = async (invoiceId, payload) =>
  unwrap(
    await api.post(
      `/staff/billing/invoices/${encodeURIComponent(invoiceId)}/follow-up`,
      payload,
    ),
  );

export const getBillingInvoiceDocument = async (
  invoiceId,
  { download = false } = {},
) =>
  unwrap(
    await api.get(
      `/staff/billing/invoices/${encodeURIComponent(invoiceId)}/document`,
      { params: { download: Boolean(download) } },
    ),
  );

export const recordBillingPayment = async (invoiceId, payload) =>
  unwrap(
    await api.post(
      `/staff/billing/invoices/${encodeURIComponent(invoiceId)}/payments`,
      payload,
    ),
  );

export const listBillingPayments = async ({
  status = "all",
  invoiceId,
  patientId,
  scope = "all",
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/billing/payments", {
      params: {
        status,
        scope,
        ...(invoiceId ? { invoiceId } : {}),
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const getBillingPayment = async (paymentId) =>
  unwrap(
    await api.get(
      `/staff/billing/payments/${encodeURIComponent(paymentId)}`,
    ),
  );

export const getBillingPaymentReceipt = async (paymentId) =>
  unwrap(
    await api.get(
      `/staff/billing/payments/${encodeURIComponent(paymentId)}/receipt`,
    ),
  );

export const listBillingRefunds = async ({
  status = "all",
  paymentId,
  invoiceId,
  patientId,
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/billing/refunds", {
      params: {
        status,
        ...(paymentId ? { paymentId } : {}),
        ...(invoiceId ? { invoiceId } : {}),
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const getBillingRefund = async (refundId) =>
  unwrap(
    await api.get(`/staff/billing/refunds/${encodeURIComponent(refundId)}`),
  );

export const requestBillingRefund = async (payload) =>
  unwrap(await api.post("/staff/billing/refunds", payload));

const refundAction = async (refundId, action, payload = {}) =>
  unwrap(
    await api.post(
      `/staff/billing/refunds/${encodeURIComponent(refundId)}/${action}`,
      payload,
    ),
  );

export const approveBillingRefund = async (refundId, payload = {}) =>
  refundAction(refundId, "approve", payload);

export const rejectBillingRefund = async (refundId, payload) =>
  refundAction(refundId, "reject", payload);

export const processBillingRefund = async (refundId, payload = {}) =>
  refundAction(refundId, "process", payload);

export const completeBillingRefund = async (refundId, payload) =>
  refundAction(refundId, "complete", payload);

export const failBillingRefund = async (refundId, payload) =>
  refundAction(refundId, "fail", payload);

export const cancelBillingRefund = async (refundId, payload = {}) =>
  refundAction(refundId, "cancel", payload);
