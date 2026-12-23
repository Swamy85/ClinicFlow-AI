import api from "./api.js";

export const getPatientInvoices = async ({ page = 1, limit = 10, status = "all", signal } = {}) => {
  const response = await api.get("/patients/me/invoices", { params: { page, limit, status }, signal });
  return response.data;
};

export const getPatientInvoiceDetails = async (invoiceId, { signal } = {}) => {
  const response = await api.get(`/patients/me/invoices/${encodeURIComponent(invoiceId)}`, { signal });
  return response.data;
};

export const getPatientInvoiceDocument = async (invoiceId) => {
  const response = await api.get(`/patients/me/invoices/${encodeURIComponent(invoiceId)}/document`, { params: { download: 1 } });
  return response.data;
};
