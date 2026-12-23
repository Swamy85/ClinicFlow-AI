import api from "./api";

const unwrap = (response) => response.data?.data;

const rangeParams = ({ from, to, days } = {}) => ({
  ...(from ? { from } : {}),
  ...(to ? { to } : {}),
  ...(days ? { days } : {}),
});

export const getAdminBillingOverview = async ({ from, to, days } = {}) =>
  unwrap(
    await api.get("/admin/finance/overview", {
      params: rangeParams({ from, to, days }),
    }),
  );

export const getAdminRevenueReport = async ({ from, to, days } = {}) =>
  unwrap(
    await api.get("/admin/finance/reports/revenue", {
      params: rangeParams({ from, to, days }),
    }),
  );

export const listAdminInvoices = async ({
  status = "all",
  patientId,
  q = "",
  sort = "issuedAt",
  order = "desc",
  from,
  to,
  days,
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/admin/finance/invoices", {
      params: {
        status,
        sort,
        order,
        page,
        limit,
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        ...rangeParams({ from, to, days }),
      },
    }),
  );

export const getAdminInvoice = async (invoiceId) =>
  unwrap(
    await api.get(
      `/admin/finance/invoices/${encodeURIComponent(invoiceId)}`,
    ),
  );

export const getAdminInvoiceDocument = async (
  invoiceId,
  { download = false } = {},
) =>
  unwrap(
    await api.get(
      `/admin/finance/invoices/${encodeURIComponent(invoiceId)}/document`,
      { params: { download: Boolean(download) } },
    ),
  );

export const listAdminPayments = async ({
  status = "all",
  invoiceId,
  patientId,
  paymentMethod,
  q = "",
  from,
  to,
  days,
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/admin/finance/payments", {
      params: {
        status,
        page,
        limit,
        ...(invoiceId ? { invoiceId } : {}),
        ...(patientId ? { patientId } : {}),
        ...(paymentMethod ? { paymentMethod } : {}),
        ...(q ? { q } : {}),
        ...rangeParams({ from, to, days }),
      },
    }),
  );

export const getAdminPayment = async (paymentId) =>
  unwrap(
    await api.get(
      `/admin/finance/payments/${encodeURIComponent(paymentId)}`,
    ),
  );

export const getAdminPaymentReceipt = async (paymentId) =>
  unwrap(
    await api.get(
      `/admin/finance/payments/${encodeURIComponent(paymentId)}/receipt`,
    ),
  );

export const listAdminRefunds = async ({
  status = "all",
  paymentId,
  invoiceId,
  patientId,
  q = "",
  from,
  to,
  days,
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/admin/finance/refunds", {
      params: {
        status,
        page,
        limit,
        ...(paymentId ? { paymentId } : {}),
        ...(invoiceId ? { invoiceId } : {}),
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        ...rangeParams({ from, to, days }),
      },
    }),
  );

export const getAdminRefund = async (refundId) =>
  unwrap(
    await api.get(
      `/admin/finance/refunds/${encodeURIComponent(refundId)}`,
    ),
  );

const refundAction = async (refundId, action, payload = {}) =>
  unwrap(
    await api.post(
      `/admin/finance/refunds/${encodeURIComponent(refundId)}/${action}`,
      payload,
    ),
  );

export const approveAdminRefund = async (refundId, payload = {}) =>
  refundAction(refundId, "approve", payload);

export const rejectAdminRefund = async (refundId, payload) =>
  refundAction(refundId, "reject", payload);

export const processAdminRefund = async (refundId, payload = {}) =>
  refundAction(refundId, "process", payload);

export const completeAdminRefund = async (refundId, payload) =>
  refundAction(refundId, "complete", payload);

export const failAdminRefund = async (refundId, payload) =>
  refundAction(refundId, "fail", payload);
