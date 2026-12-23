import {
  adjustMedicineStock,
  createMedicine,
  dispensePrescription,
  getDispensingRecord,
  getMedicine,
  getMedicineBatch,
  getPharmacyDashboard,
  getPharmacyPrescription,
  listDispensingRecords,
  listInventoryAlerts,
  listMedicineBatches,
  listMedicines,
  listPharmacyPrescriptions,
  listStockTransactions,
  receiveMedicineStock,
  updateMedicine,
} from "../services/pharmacy.service.js";
import {
  batchIdParamsSchema,
  batchListQuerySchema,
  dispenseCreateSchema,
  dispensingIdParamsSchema,
  dispensingListQuerySchema,
  inventoryAlertQuerySchema,
  medicineCreateSchema,
  medicineIdParamsSchema,
  medicineListQuerySchema,
  medicineUpdateSchema,
  prescriptionIdParamsSchema,
  prescriptionListQuerySchema,
  stockAdjustmentSchema,
  stockReceiveSchema,
  stockTransactionListQuerySchema,
} from "../validators/pharmacy.validators.js";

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

export const getPharmacyDashboardController = async (req, res) => {
  const data = await getPharmacyDashboard({ staffId: req.user.id });
  return ok(res, "Pharmacy dashboard retrieved successfully.", data);
};

export const listPharmacyPrescriptionsController = async (req, res) => {
  const query = parse(prescriptionListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listPharmacyPrescriptions({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Prescriptions retrieved successfully.", data);
};

export const getPharmacyPrescriptionController = async (req, res) => {
  const params = parse(prescriptionIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getPharmacyPrescription({
    staffId: req.user.id,
    prescriptionId: params.prescriptionId,
  });
  return ok(res, "Prescription retrieved successfully.", data);
};

export const dispensePrescriptionController = async (req, res) => {
  const params = parse(prescriptionIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(dispenseCreateSchema, req.body, res);
  if (!body) return undefined;
  const data = await dispensePrescription({
    staffId: req.user.id,
    prescriptionId: params.prescriptionId,
    ...body,
  });
  return ok(res, "Medicines dispensed successfully.", data, 201);
};

export const listMedicinesController = async (req, res) => {
  const query = parse(medicineListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listMedicines({ staffId: req.user.id, ...query });
  return ok(res, "Medicines retrieved successfully.", data);
};

export const createMedicineController = async (req, res) => {
  const body = parse(medicineCreateSchema, req.body, res);
  if (!body) return undefined;
  const data = await createMedicine({ staffId: req.user.id, ...body });
  return ok(res, "Medicine created successfully.", data, 201);
};

export const getMedicineController = async (req, res) => {
  const params = parse(medicineIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getMedicine({
    staffId: req.user.id,
    medicineId: params.medicineId,
  });
  return ok(res, "Medicine retrieved successfully.", data);
};

export const updateMedicineController = async (req, res) => {
  const params = parse(medicineIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(medicineUpdateSchema, req.body, res);
  if (!body) return undefined;
  const data = await updateMedicine({
    staffId: req.user.id,
    medicineId: params.medicineId,
    ...body,
  });
  return ok(res, "Medicine updated successfully.", data);
};

export const receiveMedicineStockController = async (req, res) => {
  const params = parse(medicineIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(stockReceiveSchema, req.body, res);
  if (!body) return undefined;
  const data = await receiveMedicineStock({
    staffId: req.user.id,
    medicineId: params.medicineId,
    ...body,
  });
  return ok(res, "Stock received successfully.", data, 201);
};

export const adjustMedicineStockController = async (req, res) => {
  const body = parse(stockAdjustmentSchema, req.body, res);
  if (!body) return undefined;
  const data = await adjustMedicineStock({
    staffId: req.user.id,
    ...body,
  });
  return ok(res, "Stock adjustment recorded successfully.", data, 201);
};

export const listStockTransactionsController = async (req, res) => {
  const query = parse(stockTransactionListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listStockTransactions({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Stock history retrieved successfully.", data);
};

export const listMedicineBatchesController = async (req, res) => {
  const query = parse(batchListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listMedicineBatches({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Medicine batches retrieved successfully.", data);
};

export const getMedicineBatchController = async (req, res) => {
  const params = parse(batchIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getMedicineBatch({
    staffId: req.user.id,
    batchId: params.batchId,
  });
  return ok(res, "Medicine batch retrieved successfully.", data);
};

export const listDispensingRecordsController = async (req, res) => {
  const query = parse(dispensingListQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listDispensingRecords({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Dispensing history retrieved successfully.", data);
};

export const getDispensingRecordController = async (req, res) => {
  const params = parse(dispensingIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const data = await getDispensingRecord({
    staffId: req.user.id,
    dispensingId: params.dispensingId,
  });
  return ok(res, "Dispensing record retrieved successfully.", data);
};

export const listInventoryAlertsController = async (req, res) => {
  const query = parse(inventoryAlertQuerySchema, req.query, res);
  if (!query) return undefined;
  const data = await listInventoryAlerts({
    staffId: req.user.id,
    ...query,
  });
  return ok(res, "Inventory alerts retrieved successfully.", data);
};
