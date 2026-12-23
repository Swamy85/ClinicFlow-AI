import api from "./api.js";

export const getPatientPayments = async ({ page = 1, limit = 10, status = "all", signal } = {}) => {
  const response = await api.get("/patients/me/payments", { params: { page, limit, status }, signal });
  return response.data;
};

export const getPatientPaymentDetails = async (paymentId, { signal } = {}) => {
  const response = await api.get(`/patients/me/payments/${encodeURIComponent(paymentId)}`, { signal });
  return response.data;
};

export const getPatientPaymentStatusSummary = async ({ signal } = {}) => {
  const response = await api.get("/patients/me/payments/status-summary", { signal });
  return response.data;
};
