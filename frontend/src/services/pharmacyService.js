import api from "./api";

const unwrap = (response) => response.data?.data;

export const getPharmacyDashboard = async () =>
  unwrap(await api.get("/staff/pharmacy/dashboard"));

export const listPharmacyPrescriptions = async ({
  status = "all",
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/pharmacy/prescriptions", {
      params: { ...(status !== "all" ? { status } : {}), ...(q ? { q } : {}), page, limit },
    }),
  );

export const getPharmacyPrescription = async (prescriptionId) =>
  unwrap(await api.get(`/staff/pharmacy/prescriptions/${prescriptionId}`));

export const dispensePharmacyPrescription = async (
  prescriptionId,
  { items, notes = "", idempotencyKey } = {},
) =>
  unwrap(
    await api.post(`/staff/pharmacy/prescriptions/${prescriptionId}/dispense`, {
      items,
      ...(notes ? { notes } : {}),
      ...(idempotencyKey ? { idempotencyKey } : {}),
    }),
  );

export const listPharmacyMedicines = async ({
  q = "",
  category = "",
  status = "all",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/pharmacy/medicines", {
      params: {
        ...(q ? { q } : {}),
        ...(category ? { category } : {}),
        ...(status !== "all" ? { status } : {}),
        page,
        limit,
      },
    }),
  );

export const getPharmacyMedicine = async (medicineId) =>
  unwrap(await api.get(`/staff/pharmacy/medicines/${medicineId}`));

export const createPharmacyMedicine = async (data) =>
  unwrap(await api.post("/staff/pharmacy/medicines", data));

export const updatePharmacyMedicine = async (medicineId, data) =>
  unwrap(await api.patch(`/staff/pharmacy/medicines/${medicineId}`, data));

export const receivePharmacyStock = async (medicineId, data) =>
  unwrap(await api.post(`/staff/pharmacy/medicines/${medicineId}/stock`, data));

export const adjustPharmacyStock = async (data) =>
  unwrap(await api.post("/staff/pharmacy/stock/adjustments", data));

export const listPharmacyStockTransactions = async ({
  medicineId,
  batchId,
  type = "all",
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/pharmacy/stock/transactions", {
      params: {
        ...(medicineId ? { medicineId } : {}),
        ...(batchId ? { batchId } : {}),
        ...(type !== "all" ? { type } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const listPharmacyBatches = async ({
  medicineId,
  status = "all",
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/pharmacy/batches", {
      params: {
        ...(medicineId ? { medicineId } : {}),
        ...(status !== "all" ? { status } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const getPharmacyBatch = async (batchId) =>
  unwrap(await api.get(`/staff/pharmacy/batches/${batchId}`));

export const listPharmacyDispensings = async ({
  prescriptionId,
  patientId,
  q = "",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/pharmacy/dispensings", {
      params: {
        ...(prescriptionId ? { prescriptionId } : {}),
        ...(patientId ? { patientId } : {}),
        ...(q ? { q } : {}),
        page,
        limit,
      },
    }),
  );

export const getPharmacyDispensing = async (dispensingId) =>
  unwrap(await api.get(`/staff/pharmacy/dispensings/${dispensingId}`));

export const listPharmacyAlerts = async ({
  type = "low_stock",
  status = "open",
  page = 1,
  limit = 20,
} = {}) =>
  unwrap(
    await api.get("/staff/pharmacy/alerts", {
      params: { type, status, page, limit },
    }),
  );
