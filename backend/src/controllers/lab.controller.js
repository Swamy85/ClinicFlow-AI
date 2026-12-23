import { sendInlineOrAttachment } from "./documentContent.controller.js";
import { STAFF_PERMISSIONS } from "../constants/permissions.js";
import {
  amendApprovedLabResult,
  collectLabSample,
  completeLabProcessing,
  createDoctorLabOrder,
  createLabResultDraft,
  getLabDashboard,
  getLabOrderDetails,
  getLabReportDocumentContent,
  getLaboratoryVerificationQueue,
  listDoctorLabOrders,
  listLabOrders,
  listLabProcessing,
  listLabReportsForOrder,
  listLabResults,
  listLabSamples,
  releaseLabOrderToPatient,
  startLabProcessing,
  submitLabResult,
  updateLabResultDraft,
  updateLabSampleStatus,
  uploadLabReport,
  verifyLabReport,
  verifyLabResult,
} from "../services/lab.service.js";
import {
  doctorLabOrderCreateSchema,
  doctorLabOrderListQuerySchema,
  labOrderIdParamsSchema,
  labOrderListQuerySchema,
  labOrderTestParamsSchema,
  labProcessingCompleteSchema,
  labProcessingListQuerySchema,
  labReportIdParamsSchema,
  labReportUploadSchema,
  labReportVerificationSchema,
  labResultCreateSchema,
  labResultIdParamsSchema,
  labResultListQuerySchema,
  labResultUpdateSchema,
  labSampleCreateSchema,
  labSampleIdParamsSchema,
  labSampleListQuerySchema,
  labSampleStatusSchema,
  labVerificationSchema,
} from "../validators/lab.validators.js";
import { labReportDocumentQuerySchema } from "../validators/labReport.validators.js";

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

const isVerifier = (req) =>
  Array.isArray(req.staffPermissions) &&
  req.staffPermissions.includes(STAFF_PERMISSIONS.LAB_RESULT_VERIFY);

const ok = (res, message, data, status = 200) =>
  res.status(status).json({ success: true, message, data });

export const getLabDashboardController = async (req, res) => {
  const data = await getLabDashboard({
    staffId: req.user.id,
    canVerify: isVerifier(req),
  });

  return ok(res, "Laboratory dashboard retrieved successfully.", data);
};

export const listLabOrdersController = async (req, res) => {
  const query = parse(labOrderListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listLabOrders({ ...query, canVerify: isVerifier(req) });

  return ok(res, "Laboratory orders retrieved successfully.", data);
};

export const getLabOrderController = async (req, res) => {
  const params = parse(labOrderIdParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await getLabOrderDetails({
    orderId: params.orderId,
    canVerify: isVerifier(req),
  });

  return ok(res, "Laboratory order retrieved successfully.", data);
};

export const collectLabSampleController = async (req, res) => {
  const params = parse(labOrderIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labSampleCreateSchema, req.body, res);
  if (!body) return undefined;

  const data = await collectLabSample({
    staffId: req.user.id,
    orderId: params.orderId,
    testId: body.testId,
    sampleType: body.sampleType,
    collectedAt: body.collectedAt,
    notes: body.notes,
  });

  return ok(
    res,
    data.recollection
      ? "Recollection sample collected successfully."
      : "Laboratory sample collected successfully.",
    data,
    data.recollection ? 200 : 201,
  );
};

export const listLabSamplesController = async (req, res) => {
  const query = parse(labSampleListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listLabSamples(query);

  return ok(res, "Laboratory samples retrieved successfully.", data);
};

export const updateLabSampleStatusController = async (req, res) => {
  const params = parse(labSampleIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labSampleStatusSchema, req.body, res);
  if (!body) return undefined;

  const data = await updateLabSampleStatus({
    staffId: req.user.id,
    sampleId: params.sampleId,
    status: body.status,
    reason: body.reason,
  });

  return ok(res, "Laboratory sample status updated successfully.", data);
};

export const startLabProcessingController = async (req, res) => {
  const params = parse(labSampleIdParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await startLabProcessing({
    staffId: req.user.id,
    sampleId: params.sampleId,
  });

  return ok(
    res,
    data.alreadyStarted
      ? "This sample is already being processed."
      : "Laboratory test processing started successfully.",
    data,
    data.alreadyStarted ? 200 : 201,
  );
};

export const completeLabProcessingController = async (req, res) => {
  const params = parse(labSampleIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labProcessingCompleteSchema, req.body, res);
  if (!body) return undefined;

  const data = await completeLabProcessing({
    staffId: req.user.id,
    sampleId: params.sampleId,
    notes: body.notes,
  });

  return ok(res, "Laboratory test processing completed successfully.", data);
};

export const listLabProcessingController = async (req, res) => {
  const query = parse(labProcessingListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listLabProcessing(query);

  return ok(res, "Laboratory processing records retrieved successfully.", data);
};

export const createLabResultController = async (req, res) => {
  const params = parse(labOrderTestParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labResultCreateSchema, req.body, res);
  if (!body) return undefined;

  const data = await createLabResultDraft({
    staffId: req.user.id,
    orderId: params.orderId,
    testId: params.testId,
    data: body,
  });

  return ok(res, "Laboratory result draft saved successfully.", data, 201);
};

export const updateLabResultController = async (req, res) => {
  const params = parse(labResultIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labResultUpdateSchema, req.body, res);
  if (!body) return undefined;

  const data = await updateLabResultDraft({
    staffId: req.user.id,
    resultId: params.resultId,
    data: body,
  });

  return ok(res, "Laboratory result draft updated successfully.", data);
};

export const submitLabResultController = async (req, res) => {
  const params = parse(labResultIdParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await submitLabResult({
    staffId: req.user.id,
    resultId: params.resultId,
  });

  return ok(res, "Laboratory result submitted for verification.", data);
};

export const amendLabResultController = async (req, res) => {
  const params = parse(labResultIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labResultUpdateSchema, req.body, res);
  if (!body) return undefined;

  const data = await amendApprovedLabResult({
    staffId: req.user.id,
    resultId: params.resultId,
    data: body,
  });

  return ok(
    res,
    "Laboratory result amendment draft created successfully.",
    data,
    201,
  );
};

export const verifyLabResultController = async (req, res) => {
  const params = parse(labResultIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labVerificationSchema, req.body, res);
  if (!body) return undefined;

  const data = await verifyLabResult({
    staffId: req.user.id,
    resultId: params.resultId,
    decision: body.decision,
    reason: body.reason,
  });

  return ok(
    res,
    body.decision === "approved"
      ? "Laboratory result approved successfully."
      : "Laboratory result rejected and returned for correction.",
    data,
  );
};

export const listLabResultsController = async (req, res) => {
  const query = parse(labResultListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listLabResults(query);

  return ok(res, "Laboratory results retrieved successfully.", data);
};

export const getVerificationQueueController = async (req, res) => {
  const query = parse(labResultListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await getLaboratoryVerificationQueue({
    page: query.page,
    limit: query.limit,
  });

  return ok(res, "Laboratory verification queue retrieved successfully.", data);
};

export const uploadLabReportController = async (req, res) => {
  const params = parse(labOrderIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labReportUploadSchema, req.body, res);
  if (!body) return undefined;

  const data = await uploadLabReport({
    staffId: req.user.id,
    orderId: params.orderId,
    file: req.file,
    data: body,
  });

  return ok(res, "Laboratory report uploaded successfully.", data, 201);
};

export const listLabReportsController = async (req, res) => {
  const params = parse(labOrderIdParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await listLabReportsForOrder({ orderId: params.orderId });

  return ok(res, "Laboratory reports retrieved successfully.", data);
};

export const verifyLabReportController = async (req, res) => {
  const params = parse(labReportIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const body = parse(labReportVerificationSchema, req.body, res);
  if (!body) return undefined;

  const data = await verifyLabReport({
    staffId: req.user.id,
    reportId: params.reportId,
    decision: body.decision,
    reason: body.reason,
  });

  return ok(
    res,
    body.decision === "approved"
      ? "Laboratory report approved successfully."
      : "Laboratory report rejected successfully.",
    data,
  );
};

export const getLabReportDocumentContentController = async (req, res) => {
  const params = parse(labReportIdParamsSchema, req.params, res);
  if (!params) return undefined;
  const query = parse(labReportDocumentQuerySchema, req.query, res);
  if (!query) return undefined;

  const result = await getLabReportDocumentContent({
    reportId: params.reportId,
    download: Boolean(query.download),
  });

  return sendInlineOrAttachment(res, result);
};

export const createDoctorLabOrderController = async (req, res) => {
  const body = parse(doctorLabOrderCreateSchema, req.body, res);
  if (!body) return undefined;

  const data = await createDoctorLabOrder({ doctorId: req.user.id, data: body });

  return ok(res, "Laboratory order created successfully.", data, 201);
};

export const listDoctorLabOrdersController = async (req, res) => {
  const query = parse(doctorLabOrderListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listDoctorLabOrders({ doctorId: req.user.id, ...query });

  return ok(res, "Laboratory orders retrieved successfully.", data);
};

export const releaseLabOrderController = async (req, res) => {
  const params = parse(labOrderIdParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await releaseLabOrderToPatient({
    doctorId: req.user.id,
    orderId: params.orderId,
  });

  return ok(
    res,
    "Verified laboratory results released to the patient portal.",
    data,
  );
};
