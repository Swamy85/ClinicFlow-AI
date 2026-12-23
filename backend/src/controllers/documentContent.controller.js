import {
  diagnosticReportDocumentQuerySchema,
} from "../validators/diagnosticReport.validators.js";
import { labReportDocumentQuerySchema } from "../validators/labReport.validators.js";
import {
  patientDocumentDownloadParamsSchema,
  patientDocumentDownloadQuerySchema,
} from "../validators/patientDocument.validators.js";
import { prescriptionDocumentQuerySchema } from "../validators/prescription.validators.js";
import {
  getDoctorPrescriptionDocumentContent,
  getPatientDocumentContent,
} from "../services/documentContent.service.js";
import { prescriptionIdParamsSchema } from "../validators/prescription.validators.js";

const OBJECT_ID = /^[a-f\d]{24}$/i;

const validationErrors = (error) =>
  error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));

export const sendInlineOrAttachment = (res, result) => {
  const encodedFilename = encodeURIComponent(result.filename);
  res.setHeader("Content-Type", result.mimeType);
  res.setHeader("Content-Length", result.buffer.length);
  // RFC 6266: provide an ASCII fallback plus an encoded UTF-8 filename.
  res.setHeader(
    "Content-Disposition",
    `${result.disposition}; filename="${result.filename.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodedFilename}`
  );
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(200).send(result.buffer);
};

const invalidId = (res, message) =>
  res.status(400).json({ success: false, message });

const invalidQuery = (res, error) =>
  res.status(400).json({
    success: false,
    message: "Invalid document request.",
    errors: validationErrors(error),
  });

export const getMyDocumentContent = async (req, res) => {
  const params = patientDocumentDownloadParamsSchema.safeParse(req.params);
  if (!params.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid document source or record ID.",
      errors: validationErrors(params.error),
    });
  }
  const query = patientDocumentDownloadQuerySchema.safeParse(req.query);
  if (!query.success) return invalidQuery(res, query.error);

  const result = await getPatientDocumentContent({
    patientId: req.user.id,
    sourceType: params.data.sourceType,
    sourceRecordId: params.data.sourceRecordId,
    download: Boolean(query.data.download),
  });

  return sendInlineOrAttachment(res, result);
};

export const getMyLabReportDocumentContent = async (req, res) => {
  if (!OBJECT_ID.test(String(req.params.reportId || ""))) {
    return invalidId(res, "Invalid report identifier.");
  }
  const query = labReportDocumentQuerySchema.safeParse(req.query);
  if (!query.success) return invalidQuery(res, query.error);

  const result = await getPatientDocumentContent({
    patientId: req.user.id,
    sourceType: "lab-report",
    sourceRecordId: req.params.reportId,
    download: Boolean(query.data.download),
  });

  return sendInlineOrAttachment(res, result);
};

export const getMyDiagnosticReportDocumentContent = async (req, res) => {
  if (!OBJECT_ID.test(String(req.params.reportId || ""))) {
    return invalidId(res, "Invalid report identifier.");
  }
  const query = diagnosticReportDocumentQuerySchema.safeParse(req.query);
  if (!query.success) return invalidQuery(res, query.error);

  const result = await getPatientDocumentContent({
    patientId: req.user.id,
    sourceType: "diagnostic-report",
    sourceRecordId: req.params.reportId,
    download: Boolean(query.data.download),
  });

  return sendInlineOrAttachment(res, result);
};

export const getMyPrescriptionDocumentContent = async (req, res) => {
  if (!OBJECT_ID.test(String(req.params.prescriptionId || ""))) {
    return invalidId(res, "Invalid prescription identifier.");
  }
  const query = prescriptionDocumentQuerySchema.safeParse(req.query);
  if (!query.success) return invalidQuery(res, query.error);

  const result = await getPatientDocumentContent({
    patientId: req.user.id,
    sourceType: "prescription",
    sourceRecordId: req.params.prescriptionId,
    download: Boolean(query.data.download),
  });

  return sendInlineOrAttachment(res, result);
};

export const getMyDoctorPrescriptionDocumentContent = async (req, res) => {
  const params = prescriptionIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    return res.status(400).json({ success: false, message: "Invalid prescription identifier." });
  }
  const query = prescriptionDocumentQuerySchema.safeParse(req.query);
  if (!query.success) return invalidQuery(res, query.error);

  const result = await getDoctorPrescriptionDocumentContent({
    doctorId: req.user.id,
    prescriptionId: params.data.prescriptionId,
    download: Boolean(query.data.download),
  });
  return sendInlineOrAttachment(res, result);
};
